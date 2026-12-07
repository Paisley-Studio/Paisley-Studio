/* =========================================================
   EXAM REPORT CARDS — Paisley Studio
   -----------------------------------------------------------
   ReportCards.mountTutor(host, { uid, name, onOpenExams })
     Exam Management > Report cards (tutor): the students they teach in the chosen report
     period, filtered by Year, Key Stage, subject and state. Opening a student shows the
     whole report card with the tutor's subjects highlighted; for each one the marks come
     straight from the graded exams, and the tutor writes (types or handwrites) the
     comment, signs and presses Submit for review. Submitted cards move to "Done".
   ReportCards.mountAdmin(host, { uid, name, onOpenExams })
     Exam Management > Report cards (Studio Desk): Generate report cards for an exam
     series, follow which tutors have signed, add the Principal's remarks, signature and
     stamp card by card (or sign and stamp all at once), then Release them all at once.
     Past periods are closed, never deleted, and the next exams get a new period.
   ReportCards.mountViewer(host, { role: 'student' | 'parent', uid, childId })
     Released report cards: view on screen and download the PDF (the same PDF as the email).
     childId: a string or a function (the parent portal's current child).
   ReportCards.refreshAll()   re-renders every viewer (the parent portal calls it on a child change).

   Data and every write: functions/report-cards.js (callables examReportCards and
   examReportCardPdf). The browser only reads reportCycles / reportCards (+ ink).
   Needs firebase compat (firestore, auth, functions) and lms-helpers.js (KEY_STAGES,
   LMZ_KEY_STAGE_YEARS, LMZ_SUBJECTS). PaisleyUI is used when present.
========================================================= */
(function (global) {
  'use strict';

  /* The logo with a transparent background (the white edge baked into the old file removed), served by hosting. */
  var LOGO = '/img/paisley-logo-clear.png';
  var LOGO_OLD = 'https://aws-filez.s3.eu-north-1.amazonaws.com/cropped-Paisely-logo-Resized.png';
  var FS = function () { return global.db || firebase.firestore(); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function toDate(ts) { if (!ts) return null; if (ts.toDate) return ts.toDate(); if (ts.seconds != null) return new Date(ts.seconds * 1000); var d = new Date(ts); return isNaN(d.getTime()) ? null : d; }
  function fmtDate(d) { return d ? d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : ''; }
  function dayStr(s) { if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s || ''))) return ''; return new Date(s + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); }
  function longDay(s) { if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s || ''))) return ''; return new Date(s + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); }
  function todayStr() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function ksNum(ks) { var m = /Key Stage\s*(\d)/i.exec(String(ks || '')); return m ? Number(m[1]) : null; }
  function ksShort(ks) { var n = ksNum(ks); return n ? 'KS' + n : String(ks || ''); }
  function keyStages() { return (global.KEY_STAGES || ['Key Stage 2 (Years 3-6)', 'Key Stage 3 (Years 7-9)', 'Key Stage 4 (Years 10-11) — IGCSE', 'Key Stage 5 (Years 12-13) — A-Level']).filter(function (k) { return ksNum(k); }); }
  function yearsOf(ks) { var n = ksNum(ks), Y = global.LMZ_KEY_STAGE_YEARS || { 2: [3, 4, 5, 6], 3: [7, 8, 9], 4: [10, 11], 5: [12, 13] }; return (n && Y[n]) || []; }
  var BOARDS = { cambridge: 'Cambridge', edexcel: 'Pearson Edexcel', oxford_aqa: 'Oxford AQA' };
  var SCALES = {
    letters: [['A*', 90], ['A', 80], ['B', 70], ['C', 60], ['D', 50], ['E', 40], ['U', 0]],
    numbers: [['9', 90], ['8', 80], ['7', 70], ['6', 60], ['5', 50], ['4', 40], ['3', 30], ['2', 20], ['1', 10], ['U', 0]]
  };
  function descriptor(p) { if (p == null) return ''; return p >= 80 ? 'Excellent' : p >= 70 ? 'Very good' : p >= 60 ? 'Good' : p >= 50 ? 'Fair' : 'Needs support'; }
  function num(n) { if (n == null || !isFinite(n)) return '–'; return Number.isInteger(n) ? String(n) : String(Math.round(n * 10) / 10); }
  function initials(n) { return String(n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(function (w) { return w[0]; }).join('').toUpperCase(); }
  function call(action, data) { return firebase.functions().httpsCallable('examReportCards')(Object.assign({}, data || {}, { action: action })).then(function (r) { return r.data; }); }
  function errText(e) { var m = (e && (e.message || e.code)) || 'Something went wrong. Please try again.'; return String(m).replace(/^.*?:\s*(?=[A-Z])/, ''); }
  function ui() { return global.PaisleyUI || null; }
  function toast(msg, type) { if (ui()) ui().toast(msg, type || 'success'); }
  function alertBox(msg, title, type) { if (ui()) return ui().alert(msg, { title: title, type: type || 'info' }); global.alert(msg); return Promise.resolve(); }
  function confirmBox(msg, o) { if (ui()) return ui().confirm(msg, o || {}); return Promise.resolve(global.confirm(msg)); }
  function subjectsOf(card) {
    var s = card.subjects || {};
    return Object.keys(s).map(function (k) { return Object.assign({ key: k }, s[k]); }).sort(function (a, b) { return String(a.subjectName).localeCompare(String(b.subjectName)); });
  }
  function downloadB64(b64, name) {
    var bin = atob(b64), bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    var url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
    var a = document.createElement('a'); a.href = url; a.download = name || 'Report card.pdf';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }
  function downloadPdf(cardId, btn) {
    var old = btn ? btn.innerHTML : '';
    if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Preparing PDF…'; }
    return firebase.functions().httpsCallable('examReportCardPdf')({ cardId: cardId })
      .then(function (r) { downloadB64(r.data.base64, r.data.fileName); })
      .catch(function (e) { alertBox('The PDF could not be prepared: ' + errText(e), 'Report card', 'error'); })
      .then(function () { if (btn) { btn.disabled = false; btn.innerHTML = old; } });
  }
  function loadInk(cardId) {
    return FS().collection('reportCards').doc(cardId).collection('ink').get().then(function (snap) {
      var m = {}; snap.docs.forEach(function (d) { m[d.id] = d.data() || {}; }); return m;
    }).catch(function () { return {}; });
  }

  /* ---------------------------------------------------------- styles */
  function style() {
    if (document.getElementById('rc-style')) return;
    if (!document.querySelector('link[href*="family=Quicksand"]')) {
      var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=Quicksand:wght@500;600;700&display=swap'; document.head.appendChild(l);
    }
    var st = document.createElement('style'); st.id = 'rc-style';
    st.textContent = [
      '.rc{--rc-deep:#245F5A;--rc-teal:#55BFB3;--rc-sage:#E5F2EF;--rc-paper:#F1F9F7;--rc-line:rgba(38,51,49,.12);--rc-muted:#5A6E6A;--rc-ink:#263331;--rc-gold:#C9A23F;--rc-amber:#B7791F;--rc-stamp:#1F4E8C;font-family:Quicksand,var(--font,Arial),sans-serif;display:grid;gap:1rem;min-width:0;color:var(--rc-ink)}',
      '.rc *{box-sizing:border-box}.rc [hidden]{display:none!important}',
      '.rc-bar{display:flex;align-items:center;justify-content:space-between;gap:.8rem;flex-wrap:wrap}',
      '.rc-bar h3{margin:0;font-size:1.08rem;color:var(--rc-deep);display:flex;align-items:center;gap:.45rem}.rc-bar .sub{font-size:.8rem;color:var(--rc-muted);margin-top:.15rem;max-width:60ch}',
      '.rc-btn{display:inline-flex;align-items:center;justify-content:center;gap:.45rem;font:inherit;font-size:.8rem;font-weight:700;padding:.52rem .95rem;border-radius:10px;border:1.5px solid var(--rc-line);background:#fff;color:var(--rc-ink);cursor:pointer;white-space:nowrap;transition:border-color .2s,background .2s,color .2s,transform .1s}',
      '.rc-btn:hover{border-color:var(--rc-teal);color:var(--rc-deep)}.rc-btn:active{transform:translateY(1px)}',
      '.rc-btn.pri{background:var(--rc-deep);border-color:var(--rc-deep);color:#fff}.rc-btn.pri:hover{background:#1b4a46;color:#fff}',
      '.rc-btn.gold{background:#8a6d1f;border-color:#8a6d1f;color:#fff}.rc-btn.gold:hover{background:#735a19;color:#fff}',
      '.rc-btn.stamp{background:var(--rc-stamp);border-color:var(--rc-stamp);color:#fff}.rc-btn.stamp:hover{background:#173d6f;color:#fff}',
      '.rc-btn.sm{padding:.36rem .68rem;font-size:.75rem}.rc-btn.ghost{border-color:transparent;background:transparent}.rc-btn.ghost:hover{background:var(--rc-sage)}',
      '.rc-btn.danger{color:#C0392B}.rc-btn.danger:hover{border-color:#E74C3C}',
      '.rc-btn[disabled]{opacity:.5;cursor:not-allowed}',
      '.rc-tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:.6rem}',
      '.rc-tile{background:#fff;border:1px solid var(--rc-line);border-radius:14px;padding:.75rem .85rem;min-width:0}',
      '.rc-tile .l{font-size:.66rem;font-weight:800;letter-spacing:.07em;text-transform:uppercase;color:var(--rc-muted);display:flex;align-items:center;gap:.35rem}',
      '.rc-tile .v{font-size:1.45rem;font-weight:800;color:var(--rc-deep);line-height:1.2;margin-top:.15rem}.rc-tile .s{font-size:.74rem;color:var(--rc-muted)}',
      '.rc-prog{height:8px;border-radius:99px;background:var(--rc-sage);overflow:hidden}.rc-prog>span{display:block;height:100%;background:linear-gradient(90deg,var(--rc-teal),var(--rc-deep));border-radius:99px;transition:width .4s}',
      '.rc-filters{display:flex;flex-wrap:wrap;gap:.5rem;align-items:center;padding:.6rem;background:var(--rc-paper);border:1px solid var(--rc-line);border-radius:12px}',
      '.rc-filters select,.rc-filters input{font:inherit;font-size:.82rem;padding:.42rem .6rem;border:1.5px solid var(--rc-line);border-radius:9px;background:#fff;color:var(--rc-ink);min-width:0}',
      '.rc-filters input{flex:1 1 180px}.rc-filters label{font-size:.66rem;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:var(--rc-muted)}',
      '.rc-seg{display:inline-flex;flex-wrap:wrap;gap:2px;padding:3px;background:#fff;border:1px solid var(--rc-line);border-radius:11px}',
      '.rc-seg button{font:inherit;font-size:.77rem;font-weight:700;border:0;background:transparent;color:var(--rc-muted);padding:.36rem .75rem;border-radius:8px;cursor:pointer;display:inline-flex;gap:.35rem;align-items:center}',
      '.rc-seg button.on{background:var(--rc-deep);color:#fff}.rc-seg button .n{font-size:.68rem;background:rgba(0,0,0,.08);padding:.05rem .4rem;border-radius:99px}.rc-seg button.on .n{background:rgba(255,255,255,.22)}',
      '.rc-list{display:grid;gap:.55rem}',
      '.rc-row{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:.8rem;align-items:center;background:#fff;border:1px solid var(--rc-line);border-radius:14px;padding:.7rem .85rem;cursor:pointer;transition:border-color .2s,box-shadow .2s}',
      '.rc-row:hover{border-color:var(--rc-teal);box-shadow:0 6px 18px -12px rgba(36,95,90,.45)}',
      '.rc-av{width:40px;height:40px;border-radius:12px;background:var(--rc-sage);color:var(--rc-deep);display:grid;place-items:center;font-weight:800;font-size:.85rem}',
      '.rc-row .nm{font-weight:800;color:var(--rc-deep);font-size:.92rem;overflow-wrap:anywhere}.rc-row .mt{font-size:.74rem;color:var(--rc-muted);margin-top:.1rem}',
      '.rc-chips{display:flex;flex-wrap:wrap;gap:.3rem;margin-top:.35rem}',
      '.rc-chip{display:inline-flex;align-items:center;gap:.3rem;font-size:.7rem;font-weight:800;padding:.2rem .55rem;border-radius:99px;background:var(--rc-sage);color:var(--rc-deep);white-space:nowrap}',
      '.rc-chip.warn{background:#FFF1D6;color:#8a5a00}.rc-chip.ok{background:rgba(46,184,114,.14);color:#1d7a4b}.rc-chip.grey{background:rgba(90,110,106,.12);color:var(--rc-muted)}',
      '.rc-chip.blue{background:rgba(31,78,140,.12);color:var(--rc-stamp)}.rc-chip.red{background:rgba(220,60,61,.12);color:#a82a2b}.rc-chip.gold{background:rgba(201,162,63,.18);color:#7a5c12}',
      '.rc-dots{display:flex;gap:4px;flex-wrap:wrap;margin-top:.4rem}.rc-dot{width:10px;height:10px;border-radius:3px;background:#d7e2df}.rc-dot.submitted{background:#2EB872}.rc-dot.draft{background:#F5C842}.rc-dot.ungraded{background:#E67E22}',
      '.rc-pad-done{border:1px dashed var(--rc-line);border-radius:14px;background:var(--rc-paper);padding:.2rem .8rem .6rem}',
      '.rc-pad-done>summary{cursor:pointer;font-weight:800;color:var(--rc-deep);font-size:.86rem;padding:.55rem 0;display:flex;align-items:center;gap:.45rem}',
      '.rc-empty{padding:1.4rem;text-align:center;color:var(--rc-muted);font-size:.86rem;background:var(--rc-paper);border:1px dashed var(--rc-line);border-radius:14px}',
      '.rc-empty i{display:block;font-size:1.4rem;color:var(--rc-teal);margin-bottom:.45rem}',
      '.rc-cycle{background:#fff;border:1px solid var(--rc-line);border-radius:16px;padding:1rem;display:grid;gap:.6rem;cursor:pointer;transition:border-color .2s,box-shadow .2s;border-left:5px solid var(--rc-teal)}',
      '.rc-cycle:hover{border-color:var(--rc-teal);box-shadow:0 8px 22px -14px rgba(36,95,90,.5)}.rc-cycle.closed{border-left-color:#b9c7c4;opacity:.85}.rc-cycle.released{border-left-color:var(--rc-gold)}',
      '.rc-cycle b{font-size:1rem;color:var(--rc-deep)}.rc-cycle small{color:var(--rc-muted);font-size:.78rem}',
      '.rc-pc{background:#fff;border:1px solid var(--rc-line);border-radius:16px;padding:1rem 1.05rem;display:grid;gap:.7rem;cursor:pointer;transition:border-color .2s,box-shadow .2s;min-width:0}',
      '.rc-pc:hover{border-color:#7BCBC2;box-shadow:0 8px 22px -14px rgba(36,95,90,.45)}.rc-pc.closed{background:#FAFCFB}',
      '.rc-pc .top{display:flex;gap:.75rem;align-items:flex-start}.rc-pc .ic{width:42px;height:42px;border-radius:12px;background:var(--rc-deep);color:#F5C842;display:grid;place-items:center;font-size:1.05rem;flex:none}.rc-pc.closed .ic{background:#cfdad7;color:#5A6E6A}',
      '.rc-pc .ti{flex:1;min-width:0}.rc-pc .ti b{display:block;font-size:1.02rem;color:var(--rc-deep);overflow-wrap:anywhere}.rc-pc .ti small{display:block;font-size:.76rem;color:var(--rc-muted);margin-top:.1rem}',
      '.rc-pc .meta{display:flex;flex-wrap:wrap;gap:.35rem 1.2rem;font-size:.8rem;color:var(--rc-muted)}.rc-pc .meta i{color:var(--rc-teal);margin-right:.25rem}.rc-pc .meta b{color:var(--rc-ink)}',
      '.rc-pc .pg{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:.7rem;align-items:center}.rc-pc .pg small{font-size:.74rem;color:var(--rc-muted);white-space:nowrap}.rc-pc .pg small b{color:var(--rc-deep)}',
      '.rc-pc .acts{display:flex;justify-content:space-between;align-items:center;gap:.5rem;flex-wrap:wrap;border-top:1px solid rgba(38,51,49,.07);padding-top:.7rem}.rc-pc .acts .main{display:flex;gap:.4rem;flex-wrap:wrap}',
      '.rc-more{position:relative}.rc-more>summary{list-style:none}.rc-more>summary::-webkit-details-marker{display:none}',
      '.rc-menu{position:absolute;right:0;top:calc(100% + 6px);z-index:30;min-width:240px;background:#fff;border:1px solid var(--rc-line);border-radius:12px;box-shadow:0 14px 34px rgba(36,95,90,.18);padding:.3rem;display:grid}',
      '.rc-menu button{display:flex;align-items:center;gap:.55rem;width:100%;text-align:left;border:0;background:transparent;border-radius:8px;padding:.55rem .65rem;font:inherit;font-size:.84rem;color:var(--rc-ink);cursor:pointer}.rc-menu button:hover{background:var(--rc-sage)}.rc-menu button i{width:1rem;text-align:center;color:var(--rc-deep)}',
      '.rc-menu hr{border:0;border-top:1px solid rgba(38,51,49,.08);margin:.25rem 0}.rc-menu .danger,.rc-menu .danger i{color:#C0392B}',
      '.rc-go{display:inline-flex;align-items:center;gap:.4rem;font-size:.78rem;font-weight:800;color:var(--rc-deep);padding:.42rem .8rem;border:1.5px solid rgba(36,95,90,.25);border-radius:10px;background:#fff;white-space:nowrap;transition:background .2s,color .2s,border-color .2s}',
      '.rc-row:hover .rc-go{background:var(--rc-deep);border-color:var(--rc-deep);color:#fff}.rc-row .end{display:flex;align-items:center;gap:.5rem;justify-content:flex-end;flex-wrap:wrap}',
      '.rc-row .chev{color:#9fb1ad;transition:transform .2s,color .2s}.rc-row:hover .chev{color:var(--rc-deep);transform:translateX(2px)}',
      '.rc-head-acts{display:flex;gap:.4rem;flex-wrap:wrap;align-items:center}',
      '@media(max-width:640px){.rc-pc .acts{display:grid;grid-template-columns:1fr}.rc-pc .acts .main{display:grid;grid-template-columns:1fr 1fr}.rc-pc .acts .main .pri{grid-column:1/-1}.rc-more>summary{width:100%}.rc-menu{left:0;right:auto;width:100%}.rc-row{grid-template-columns:auto minmax(0,1fr)}.rc-row .end{grid-column:1/-1;justify-content:flex-start}}',
      '.rc-grid2{display:grid;grid-template-columns:1fr 1fr;gap:.7rem}@media(max-width:700px){.rc-grid2{grid-template-columns:1fr}}',
      '.rc-f{display:grid;gap:.3rem}.rc-f>label{font-size:.7rem;font-weight:800;letter-spacing:.05em;text-transform:uppercase;color:var(--rc-muted)}',
      '.rc-f input,.rc-f select,.rc-f textarea{font:inherit;font-size:.88rem;padding:.55rem .7rem;border:1.5px solid var(--rc-line);border-radius:10px;background:#fff;color:var(--rc-ink);width:100%}',
      '.rc-f input:focus,.rc-f select:focus,.rc-f textarea:focus{outline:none;border-color:var(--rc-teal);box-shadow:0 0 0 3px rgba(85,191,179,.18)}',
      '.rc-f .hint{font-size:.74rem;color:var(--rc-muted)}',
      '.rc-pick{display:flex;flex-wrap:wrap;gap:.35rem}.rc-pick label{display:inline-flex;align-items:center;gap:.35rem;font-size:.8rem;font-weight:700;padding:.35rem .65rem;border:1.5px solid var(--rc-line);border-radius:99px;cursor:pointer;background:#fff}',
      '.rc-f .rc-pick input,.rc-pick input{accent-color:var(--rc-deep);width:auto;padding:0;margin:0;box-shadow:none}.rc-pick label{white-space:nowrap}.rc-pick label:has(input:checked){border-color:var(--rc-deep);background:var(--rc-sage);color:var(--rc-deep)}',
      '.rc-note{font-size:.8rem;padding:.6rem .75rem;border-radius:10px;background:var(--rc-paper);border:1px solid var(--rc-line);color:var(--rc-ink);display:flex;gap:.5rem;align-items:flex-start;line-height:1.45}',
      '.rc-note>i{margin-top:.15rem;color:var(--rc-teal)}.rc-note.warn{background:#FFF8E8;border-color:#F3D9A4}.rc-note.warn>i{color:#B7791F}.rc-note.ok{background:#EEF9F2;border-color:#BFE6CE}.rc-note.ok>i{color:#2EB872}',
      '.rc-table{width:100%;border-collapse:collapse;font-size:.82rem}.rc-table th{text-align:left;font-size:.66rem;letter-spacing:.06em;text-transform:uppercase;color:var(--rc-muted);padding:.5rem .55rem;border-bottom:1px solid var(--rc-line);white-space:nowrap}',
      '.rc-table td{padding:.6rem .55rem;border-bottom:1px solid rgba(38,51,49,.06);vertical-align:middle}.rc-table tr.click{cursor:pointer}.rc-table tr.click:hover td{background:var(--rc-paper)}',
      '.rc-scroll{overflow-x:auto}',
      /* sheet (full-screen editor) */
      '.rc-ov{position:fixed;inset:0;z-index:2100;background:rgba(17,36,34,.55);display:flex;align-items:stretch;justify-content:center;padding:2vh 1.2vw;backdrop-filter:blur(2px)}',
      '.rc-sheet{background:#F4F8F7;border-radius:18px;width:min(1380px,100%);display:flex;flex-direction:column;overflow:hidden;box-shadow:0 30px 70px -20px rgba(0,0,0,.45);font-family:Quicksand,Arial,sans-serif;color:#263331}',
      '.rc-sheet-h{display:flex;align-items:center;gap:.6rem;padding:.7rem 1rem;background:#fff;border-bottom:1px solid rgba(38,51,49,.1);flex-wrap:wrap}',
      '.rc-sheet-h .t{flex:1 1 220px;min-width:0}.rc-sheet-h .t b{display:block;color:#245F5A;font-size:1rem;overflow-wrap:anywhere}.rc-sheet-h .t small{color:#5A6E6A;font-size:.76rem}',
      '.rc-sheet-b{flex:1;overflow:auto;display:grid;grid-template-columns:minmax(0,1.35fr) minmax(330px,.85fr);gap:1rem;padding:1rem;align-items:start}',
      '.rc-sheet-b.one{grid-template-columns:minmax(0,1fr)}',
      '@media(max-width:980px){.rc-sheet-b{grid-template-columns:1fr}.rc-ov{padding:0}.rc-sheet{border-radius:0}}',
      '.rc-side{display:grid;gap:.8rem;position:sticky;top:0}',
      '.rc-panel{background:#fff;border:1px solid rgba(38,51,49,.1);border-radius:16px;padding:.95rem;display:grid;gap:.7rem}',
      '.rc-panel h4{margin:0;font-size:.95rem;color:#245F5A;display:flex;align-items:center;gap:.45rem}.rc-panel h4 .r{margin-left:auto}',
      '.rc-tabs{display:flex;gap:.35rem;flex-wrap:wrap}',
      '.rc-mark{display:flex;align-items:center;gap:.8rem;padding:.7rem .8rem;border-radius:12px;background:#F1F9F7;border:1px solid rgba(38,51,49,.08)}',
      '.rc-mark .g{width:52px;height:52px;border-radius:12px;background:#245F5A;color:#fff;display:grid;place-items:center;font-weight:800;font-size:1.25rem;flex:none}',
      '.rc-mark .g.na{background:#cbd6d3;color:#5A6E6A;font-size:.8rem}',
      '.rc-mark b{color:#245F5A;font-size:1.05rem}.rc-mark small{display:block;color:#5A6E6A;font-size:.74rem}',
      '.rc-papers{font-size:.76rem;color:#5A6E6A;display:grid;gap:.15rem;margin-top:.2rem}',
      '.rc-check{display:flex;gap:.5rem;align-items:center;font-size:.82rem;font-weight:700;cursor:pointer}.rc-check input{width:17px;height:17px;accent-color:#245F5A}',
      '.rc-ta{font:inherit;font-size:.9rem;line-height:1.5;padding:.65rem .75rem;border:1.5px solid rgba(38,51,49,.14);border-radius:12px;width:100%;min-height:120px;resize:vertical;color:#263331;background:#fff}',
      '.rc-ta:focus{outline:none;border-color:#55BFB3;box-shadow:0 0 0 3px rgba(85,191,179,.18)}',
      '.rc-count{font-size:.72rem;color:#5A6E6A;text-align:right}.rc-count.bad{color:#B7791F}',
      '.rc-manual{border:1.5px solid rgba(85,191,179,.45);background:#F6FBFA;border-radius:12px;padding:.7rem .8rem;display:grid;gap:.55rem}',
      '.rc-manual .t{display:flex;gap:.55rem;align-items:flex-start}.rc-manual .t>i{color:#245F5A;margin-top:.2rem}.rc-manual .t b{display:block;font-size:.84rem;color:#245F5A}.rc-manual .t small{display:block;font-size:.74rem;color:#5A6E6A;margin-top:.1rem}',
      '.rc-manual .row{display:flex;gap:.55rem;align-items:flex-end;flex-wrap:wrap}.rc-manual label{display:grid;gap:.2rem;font-size:.64rem;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:#5A6E6A}',
      '.rc-manual input{font:inherit;font-size:1rem;font-weight:800;width:92px;padding:.45rem .6rem;border:1.5px solid rgba(38,51,49,.16);border-radius:10px;color:#245F5A;background:#fff}.rc-manual input:focus{outline:none;border-color:#55BFB3;box-shadow:0 0 0 3px rgba(85,191,179,.18)}',
      '.rc-manual .of{font-size:.8rem;color:#5A6E6A;padding-bottom:.6rem}',
      '.rc-manual .res{margin-left:auto;display:flex;align-items:center;gap:.5rem;padding-bottom:.2rem}.rc-manual .res b{font-size:1.1rem;color:#245F5A}.rc-manual .res .gb{min-width:40px;height:36px;padding:0 .5rem;border-radius:9px;background:#245F5A;color:#fff;display:grid;place-items:center;font-weight:800;font-size:1.05rem}.rc-manual .res small{font-size:.74rem;color:#5A6E6A}',
      '.rc-sigset .cur{border:1px solid var(--rc-line);border-radius:12px;padding:.6rem .8rem;background:#F6FBFA}.rc-sigset .cur small{display:block;font-size:.62rem;font-weight:800;letter-spacing:.08em;color:var(--rc-muted)}.rc-sigset .cur img{max-height:70px;max-width:100%;display:block;margin-top:.3rem}',
      '.rc-acts{display:flex;gap:.45rem;flex-wrap:wrap;justify-content:flex-end}.rc-acts .rc-btn{white-space:normal}',
      /* signature / handwriting pads */
      '.rc-pad{position:relative;border:1.5px dashed rgba(36,95,90,.35);border-radius:12px;background:#fff;overflow:hidden;touch-action:none}',
      '.rc-pad.lined{background-image:repeating-linear-gradient(to bottom,transparent 0,transparent 35px,rgba(85,191,179,.25) 35px,rgba(85,191,179,.25) 36px)}',
      '.rc-pad canvas{display:block;width:100%;height:100%;cursor:crosshair;touch-action:none}',
      '.rc-pad .ph{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;gap:.4rem;color:#9fb1ad;font-size:.82rem;pointer-events:none;font-weight:700}',
      '.rc-pad .base{position:absolute;left:8%;right:8%;bottom:26%;border-bottom:1px solid rgba(38,51,49,.25);pointer-events:none}',
      '.rc-pad.has .ph{display:none}',
      '.rc-pad-tools{display:flex;gap:.35rem;flex-wrap:wrap;align-items:center}.rc-pad-tools .grow{flex:1}',
      '.rc-done-box{display:flex;gap:.6rem;align-items:center;padding:.7rem .8rem;border-radius:12px;background:#EEF9F2;border:1px solid #BFE6CE;font-size:.84rem}',
      '.rc-done-box i{color:#2EB872;font-size:1.2rem}',
      /* the report card itself */
      '.rc-paperwrap{background:#fff;border-radius:8px;box-shadow:0 18px 40px -24px rgba(0,0,0,.35);min-width:0;overflow:hidden}',
      '.rc-card{position:relative;font-family:Quicksand,Arial,sans-serif;color:#263331;background:#fff;container-type:inline-size}',
      '.rc-card .hd{position:relative;overflow:hidden;background:#245F5A;color:#fff;display:flex;align-items:center;gap:1.3rem;padding:22px 26px}',
      '.rc-card .hd:before{content:"";position:absolute;right:-70px;top:-110px;width:290px;height:290px;border-radius:50%;background:rgba(85,191,179,.16)}',
      '.rc-card .hd:after{content:"";position:absolute;right:-25px;top:-65px;width:200px;height:200px;border-radius:50%;border:1px solid rgba(229,242,239,.22)}',
      '.rc-card .hd .dot{position:absolute;right:150px;bottom:12px;width:14px;height:14px;border-radius:50%;background:#C9A23F;opacity:.6}',
      '.rc-card .hd .crest{position:relative;z-index:1;flex:none}',
      '.rc-card .hd .crest img{height:92px;width:auto;display:block}',
      '.rc-card .hd .ti{position:relative;z-index:1;min-width:0}',
      '.rc-card .hd .ti .k{font-size:.64rem;font-weight:800;letter-spacing:.12em;color:#55BFB3}',
      '.rc-card .hd .ti h2{margin:.15rem 0 .2rem;font-size:1.7rem;letter-spacing:.03em;color:#fff;line-height:1.1}',
      '.rc-card .hd .ti .c{color:#E5F2EF;font-weight:800;font-size:.98rem}.rc-card .hd .ti .d{color:#bfe0da;font-size:.78rem;margin-top:.15rem}',
      '.rc-card .stripe{height:6px;background:#55BFB3;border-bottom:2px solid #C9A23F}',
      '.rc-card .in{padding:20px 24px 4px}',
      '.rc-card .who{display:flex;gap:1rem;align-items:stretch;background:#fff;border:1px solid #D5E4E0;border-left:5px solid #245F5A;padding:12px 12px 12px 16px;flex-wrap:wrap}',
      '.rc-card .who .av{width:56px;height:56px;border-radius:14px;background:#245F5A;color:#fff;display:grid;place-items:center;font-weight:800;font-size:1.15rem;flex:none;align-self:center}',
      '.rc-card .who .l{flex:1 1 260px;min-width:0}.rc-card .who .l small{font-size:.6rem;font-weight:800;letter-spacing:.1em;color:#5A6E6A}.rc-card .who .l h3{margin:.05rem 0 .45rem;font-size:1.38rem;color:#245F5A;overflow-wrap:anywhere}',
      '.rc-card .who .cells{display:flex;flex-wrap:wrap;gap:.35rem 1.5rem;border-top:1px solid #E1ECE9;padding-top:.45rem}.rc-card .who .cells div{font-size:.82rem;font-weight:800}.rc-card .who .cells span{display:block;font-size:.56rem;letter-spacing:.09em;color:#5A6E6A;font-weight:800}',
      '.rc-card .ovr{background:#245F5A;color:#fff;min-width:126px;padding:10px 12px;text-align:center;display:flex;flex-direction:column;justify-content:center;border-top:3px solid #C9A23F}',
      '.rc-card .ovr small{font-size:.62rem;letter-spacing:.1em;font-weight:800;color:#E5F2EF}.rc-card .ovr b{font-size:1.85rem;line-height:1.1}.rc-card .ovr span{font-size:.68rem;color:#E5F2EF}',
      '.rc-card .sec{margin:18px 0 10px;font-weight:800;color:#fff;font-size:.72rem;letter-spacing:.07em;background:#245F5A;border-left:4px solid #C9A23F;padding:7px 12px}',
      '.rc-card .sb{border:1px solid #D5E4E0;margin-bottom:10px;position:relative;transition:box-shadow .25s}',
      '.rc-card .sb.mine{border-color:#55BFB3;box-shadow:0 0 0 3px rgba(85,191,179,.28)}',
      '.rc-card .sb.focus{box-shadow:0 0 0 4px rgba(36,95,90,.45)}',
      '.rc-card .sb .ribbon{position:absolute;top:-9px;left:14px;z-index:1;background:#C9A23F;color:#fff;font-size:.58rem;font-weight:800;letter-spacing:.07em;padding:2px 9px;border-radius:99px}',
      '.rc-card .sb .h{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,1fr) auto 56px;gap:.8rem;align-items:center;background:#E5F2EF;border-left:5px solid #245F5A;padding:0 0 0 12px;min-height:50px}',
      '.rc-card .sb .h .n{padding:8px 0}.rc-card .sb .h .n b{display:block;color:#245F5A;font-size:.98rem}.rc-card .sb .h .n small{color:#5A6E6A;font-size:.68rem}',
      '.rc-card .sb .h .p{font-size:.66rem;color:#263331;line-height:1.45;padding:6px 0}.rc-card .sb .h .p .man{font-weight:800;color:#245F5A}',
      '.rc-card .sb .h .pc{text-align:right}.rc-card .sb .h .pc b{display:block;color:#245F5A;font-size:1.02rem}.rc-card .sb .h .pc small{color:#5A6E6A;font-size:.66rem}',
      '.rc-card .sb .h .gd{align-self:stretch;background:#245F5A;border-top:3px solid #C9A23F;color:#fff;display:grid;place-items:center;font-weight:800;font-size:1.2rem}.rc-card .sb .h .gd.abs{background:#5A6E6A;font-size:.72rem}.rc-card .sb .h .gd.na{background:#c8d5d2;border-top-color:#c8d5d2;color:#5A6E6A;font-size:.72rem}',
      '.rc-card .sb .bd{display:grid;grid-template-columns:minmax(0,1fr) 170px;gap:.8rem;padding:9px 12px 10px 17px;align-items:end}',
      '.rc-card .sb .bd .cm small{display:block;font-size:.58rem;font-weight:800;letter-spacing:.08em;color:#55BFB3;margin-bottom:.15rem}',
      '.rc-card .sb .bd .cm p{margin:0;font-size:.8rem;line-height:1.5;white-space:pre-wrap}.rc-card .sb .bd .cm img{max-width:100%;max-height:110px;display:block}',
      '.rc-card .sb .bd .cm .wait{color:#9aa9a6;font-style:italic;font-size:.78rem}.rc-card .sb .bd .cm .abs{color:#B7791F;font-weight:800;font-size:.78rem}',
      '.rc-card .sg{border-bottom:1px solid #8a9a97;min-height:40px;display:flex;align-items:flex-end}.rc-card .sg img{max-height:38px;max-width:160px;display:block}',
      '.rc-card .sgn{font-size:.62rem;color:#5A6E6A;margin-top:.2rem}',
      '.rc-card .pos{display:inline-flex;align-items:center;gap:.25rem;margin-top:.2rem;font-size:.66rem;font-weight:800;color:#8a6d1f;background:#FBF3DC;border-radius:99px;padding:.08rem .45rem;white-space:nowrap}',
      '.rc-st-tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;margin-bottom:10px}',
      '.rc-st-tile{background:#E5F2EF;border:1px solid rgba(38,51,49,.1);border-left:4px solid #C9A23F;padding:10px 14px}.rc-st-tile+.rc-st-tile{background:#F1F9F7;border-left-color:#55BFB3}',
      '.rc-st-tile small{display:block;font-size:.62rem;font-weight:800;letter-spacing:.07em;color:#5A6E6A}.rc-st-tile b{font-size:1.5rem;color:#245F5A}.rc-st-tile b span{font-size:.85rem;color:#5A6E6A;margin-left:.2rem}.rc-st-tile em{display:block;font-style:normal;font-size:.72rem;color:#5A6E6A}',
      '.rc-st-tbl{width:100%;border-collapse:collapse;font-size:.8rem}.rc-st-tbl th{text-align:left;font-size:.6rem;letter-spacing:.06em;color:#245F5A;background:#E5F2EF;padding:6px 8px}.rc-st-tbl td{padding:7px 8px;border-bottom:1px solid rgba(38,51,49,.07)}.rc-st-tbl tr:nth-child(even) td{background:#FBFDFC}',
      '.rc-spread{position:relative;height:16px;min-width:120px}.rc-spread .tr{position:absolute;left:0;right:0;top:6px;height:4px;background:rgba(38,51,49,.1);border-radius:4px}.rc-spread .rg{position:absolute;top:6px;height:4px;background:rgba(85,191,179,.6);border-radius:4px}',
      '.rc-spread .mn{position:absolute;top:2px;width:2px;height:12px;background:#5A6E6A;margin-left:-1px}.rc-spread .me{position:absolute;top:3px;width:10px;height:10px;margin-left:-5px;border-radius:50%;background:#245F5A;box-shadow:0 0 0 2px #fff}',
      '.rc-st-note{font-size:.7rem;color:#5A6E6A;margin-top:6px}',
      '.rc-pf-send{border-left:4px solid var(--rc-deep)}.rc-pf-send p{margin:0 0 .7rem;font-size:.82rem;color:var(--rc-muted);line-height:1.5;max-width:80ch}.rc-pf-send .acts{display:flex;gap:.45rem;flex-wrap:wrap;align-items:center}.rc-pf-send .last{font-size:.75rem;color:var(--rc-muted);margin-top:.6rem;display:flex;gap:.5rem;align-items:center;flex-wrap:wrap}',
      '.rc-pf{display:grid;gap:1rem}.rc-pf-cols{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:1rem}@media(max-width:980px){.rc-pf-cols{grid-template-columns:1fr}}',
      '.rc-pf-box{background:#fff;border:1px solid var(--rc-line);border-radius:14px;padding:.9rem 1rem;min-width:0}.rc-pf-box h4{margin:0 0 .6rem;font-size:.92rem;color:var(--rc-deep);display:flex;align-items:center;gap:.45rem}',
      '.rc-pf-bar{height:8px;background:rgba(38,51,49,.08);border-radius:8px;overflow:hidden;min-width:70px}.rc-pf-bar span{display:block;height:100%;background:var(--rc-teal);border-radius:0 4px 4px 0}',
      '.rc-medal{display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:50%;font-weight:800;font-size:.75rem;background:var(--rc-sage);color:var(--rc-deep)}.rc-medal.m1{background:#F5C842;color:#4d3b05}.rc-medal.m2{background:#D5DBDE;color:#2f3a3e}.rc-medal.m3{background:#E3B48A;color:#4a2a10}',
      '.rc-lead{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:.6rem}.rc-lead article{border:1px solid var(--rc-line);border-radius:12px;padding:.65rem .75rem;background:var(--rc-paper)}.rc-lead b{color:var(--rc-deep);font-size:.85rem}.rc-lead small{display:block;color:var(--rc-muted);font-size:.7rem;margin-bottom:.35rem}',
      '.rc-lead ol{margin:0;padding:0;list-style:none;display:grid;gap:.25rem}.rc-lead li{display:flex;align-items:center;gap:.45rem;font-size:.78rem}.rc-lead li span.n{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.rc-lead li .rc-medal{width:20px;height:20px;font-size:.62rem}',
      '.rc-heat{border-collapse:separate;border-spacing:2px;font-size:.74rem;min-width:100%}.rc-heat th{font-size:.62rem;letter-spacing:.05em;color:var(--rc-muted);text-align:center;padding:.3rem .35rem;white-space:nowrap}.rc-heat th.nm,.rc-heat td.nm{text-align:left;position:sticky;left:0;background:#fff;z-index:1}',
      '.rc-heat td{padding:.38rem .4rem;text-align:center;border-radius:6px;white-space:nowrap;font-weight:700}.rc-heat td.nm{font-weight:700;color:var(--rc-deep);cursor:pointer}.rc-heat td.nm:hover{text-decoration:underline}.rc-heat td small{display:block;font-size:.6rem;font-weight:700;opacity:.8}',
      '.rc-heat-key{display:flex;gap:2px;align-items:center;font-size:.66rem;color:var(--rc-muted);flex-wrap:wrap}.rc-heat-key span{padding:.15rem .45rem;border-radius:4px;font-weight:700}',
      '.rc-switch{display:inline-flex;align-items:center;gap:.5rem;font-size:.8rem;font-weight:700;color:var(--rc-deep);cursor:pointer}.rc-switch input{width:38px;height:22px;appearance:none;-webkit-appearance:none;background:#cfd8d6;border-radius:22px;position:relative;cursor:pointer;transition:background .2s;margin:0}.rc-switch input::after{content:"";position:absolute;top:3px;left:3px;width:16px;height:16px;border-radius:50%;background:#fff;transition:left .2s}.rc-switch input:checked{background:var(--rc-deep)}.rc-switch input:checked::after{left:19px}',
      '.rc-card .key{display:grid;grid-template-columns:repeat(auto-fit,minmax(56px,1fr));gap:2px}.rc-card .key div{text-align:center;background:#E5F2EF}.rc-card .key div:nth-child(even){background:#F1F9F7}',
      '.rc-card .key b{display:block;color:#fff;background:#245F5A;font-size:.82rem;padding:3px 0}.rc-card .key div:nth-child(even) b{background:#2E6E68}.rc-card .key small{display:block;font-size:.6rem;color:#245F5A;font-weight:800;padding:3px 2px}',
      '.rc-card .pr{position:relative;border:1px solid #D5E4E0;border-left:5px solid #C9A23F;background:#FBFDFC;padding:14px 16px 12px;min-height:150px;display:grid;grid-template-columns:minmax(0,1fr) 150px;gap:1rem;align-items:center}',
      '.rc-card .pr p{margin:0 0 .6rem;font-size:.84rem;line-height:1.55;white-space:pre-wrap}.rc-card .pr .wait{color:#9aa9a6;font-style:italic}',
      '.rc-card .pr .ln{border-bottom:1px solid #263331;width:min(240px,100%);min-height:44px;display:flex;align-items:flex-end}.rc-card .pr .ln img{max-height:44px;max-width:220px}',
      '.rc-card .pr .nm{font-weight:800;color:#245F5A;font-size:.8rem;margin-top:.2rem}.rc-card .pr .dt{font-size:.68rem;color:#5A6E6A}',
      '.rc-card .nt{margin-top:12px;display:inline-flex;align-items:center;gap:.45rem;font-weight:800;color:#245F5A;font-size:.8rem;background:#E5F2EF;border-radius:99px;padding:.35rem .85rem}.rc-card .nt i{color:#55BFB3}',
      '.rc-card .ft{margin-top:16px;background:#245F5A;border-top:3px solid #55BFB3;padding:9px 24px;font-size:.68rem;color:#E5F2EF;display:flex;justify-content:space-between;gap:.5rem;flex-wrap:wrap}.rc-card .ft b{color:#fff}',
      '@container (max-width:560px){.rc-card .hd{flex-direction:column;align-items:flex-start;padding:18px}.rc-card .hd .ti h2{font-size:1.3rem}.rc-card .in{padding:16px 14px 4px}.rc-card .sb .h{grid-template-columns:minmax(0,1fr) auto 50px}.rc-card .sb .h .p{grid-column:1/-1;order:5;padding-top:0}.rc-card .sb .bd{grid-template-columns:1fr}.rc-card .pr{grid-template-columns:1fr}}',
      '.rc-stamp{width:150px;height:150px;display:block;margin:auto}',
      '.rc-stamp.engrave{animation:rcEngrave .7s cubic-bezier(.2,1.6,.4,1) both}',
      '@keyframes rcEngrave{0%{transform:scale(1.9) rotate(-25deg);opacity:0;filter:blur(2px)}55%{transform:scale(.92) rotate(2deg);opacity:1;filter:none}75%{transform:scale(1.04)}100%{transform:scale(1)}}',
      '.rc-stamp-slot{display:grid;place-items:center;min-height:150px}.rc-stamp-slot .wait{width:130px;height:130px;border-radius:50%;border:2px dashed #c6d3d0;display:grid;place-items:center;text-align:center;color:#9fb1ad;font-size:.7rem;font-weight:800;padding:10px}',
      '.rc-viewer{display:grid;gap:.7rem}',
      '.rc-vc{display:flex;gap:.9rem;align-items:center;background:#fff;border:1px solid var(--rc-line);border-left:5px solid var(--rc-gold);border-radius:14px;padding:.85rem 1rem;flex-wrap:wrap}',
      '.rc-vc .ic{width:48px;height:48px;border-radius:14px;background:var(--rc-deep);color:#fff;display:grid;place-items:center;font-size:1.2rem;flex:none}',
      '.rc-vc .t{flex:1 1 200px;min-width:0}.rc-vc .t b{display:block;color:var(--rc-deep);font-size:.98rem}.rc-vc .t small{color:var(--rc-muted);font-size:.76rem}',
      '.rc-vc .ov{text-align:center;min-width:70px}.rc-vc .ov b{display:block;font-size:1.3rem;color:var(--rc-deep)}.rc-vc .ov small{font-size:.7rem;color:var(--rc-muted)}'
    ].join('\n');
    document.head.appendChild(st);
  }

  /* ---------------------------------------------------------- the stamp (SVG) */
  var stampN = 0;
  function stampSvg(date, engrave) {
    var id = 'rcs' + (++stampN);
    var d = /^\d{4}-\d{2}-\d{2}$/.test(String(date || '')) ? new Date(date + 'T12:00:00').toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).toUpperCase() : esc(date || '');
    return '<svg class="rc-stamp' + (engrave ? ' engrave' : '') + '" viewBox="0 0 120 120" role="img" aria-label="Paisley Studio stamp, approved ' + esc(d) + '">' +
      '<defs><path id="' + id + 't" d="M 19.5,60 A 40.5,40.5 0 0,1 100.5,60"/><path id="' + id + 'b" d="M 11,60 A 49,49 0 0,0 109,60"/>' +
      '<filter id="' + id + 'f"><feTurbulence type="fractalNoise" baseFrequency="1.3" numOctaves="2" seed="' + (stampN % 9) + '"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -2.2 2.1"/><feComposite in="SourceGraphic" operator="in"/></filter></defs>' +
      '<g transform="rotate(-10 60 60)" fill="#1F4E8C" stroke="#1F4E8C" filter="url(#' + id + 'f)" opacity=".92">' +
      '<circle cx="60" cy="60" r="56" fill="none" stroke-width="2.6"/><circle cx="60" cy="60" r="51.5" fill="none" stroke-width=".8"/><circle cx="60" cy="60" r="34" fill="none" stroke-width=".9"/>' +
      '<text stroke="none" font-family="Quicksand,Arial,sans-serif" font-weight="700" font-size="9.5" letter-spacing="1.2"><textPath href="#' + id + 't" startOffset="50%" text-anchor="middle">PAISLEY STUDIO</textPath></text>' +
      '<text stroke="none" font-family="Quicksand,Arial,sans-serif" font-weight="700" font-size="6" letter-spacing=".6"><textPath href="#' + id + 'b" startOffset="50%" text-anchor="middle">OFFICE OF THE PRINCIPAL</textPath></text>' +
      '<circle cx="13" cy="60" r="1.7" stroke="none"/><circle cx="107" cy="60" r="1.7" stroke="none"/>' +
      '<text x="60" y="57" stroke="none" text-anchor="middle" font-family="Quicksand,Arial,sans-serif" font-weight="700" font-size="9">APPROVED</text>' +
      '<line x1="36" y1="61" x2="84" y2="61" stroke-width=".7"/>' +
      '<text x="60" y="71" stroke="none" text-anchor="middle" font-family="Quicksand,Arial,sans-serif" font-weight="700" font-size="7.6">' + d + '</text>' +
      '</g></svg>';
  }

  /* ---------------------------------------------------------- the report card (screen) */
  /* ---------------------------------------------------------- class standing
     Same arithmetic as standingsOf in functions/report-cards.js (keep the two in step): every
     subject and the overall mark ranked in the Year group (Key Stage + Year) and the whole Key
     Stage, ties share a place, absent or unmarked subjects are not ranked. */
  function r1(n) { return Math.round(n * 10) / 10; }
  function statOf(values, mine) {
    if (mine == null || !isFinite(mine) || !values.length) return null;
    var m = r1(mine), vs = values.map(r1);
    return { position: 1 + vs.filter(function (v) { return v > m; }).length, of: vs.length,
      mean: r1(vs.reduce(function (a, v) { return a + v; }, 0) / vs.length), top: Math.max.apply(null, vs), low: Math.min.apply(null, vs) };
  }
  function rankedSub(x) { return !!x && !x.absent && x.pct != null && isFinite(x.pct); }
  function overallPct(card) {
    var l = Object.keys(card.subjects || {}).map(function (k) { return card.subjects[k]; }).filter(rankedSub);
    return l.length ? r1(l.reduce(function (a, x) { return a + x.pct; }, 0) / l.length) : null;
  }
  function yearKey(c) { return c.year != null && isFinite(c.year) ? String(c.keyStage || '') + '|' + Number(c.year) : ''; }
  function standingsOf(cards, hidden) {
    var G = { year: {}, ks: {} };
    function add(kind, key, sub, pct) { if (!key || pct == null || !isFinite(pct)) return; var k = key + '#' + sub; (G[kind][k] = G[kind][k] || []).push(pct); }
    function pick(kind, key, sub, pct) { return key ? statOf(G[kind][key + '#' + sub] || [], pct) : null; }
    cards.forEach(function (c) {
      var yk = yearKey(c), kk = String(c.keyStage || ''), ov = overallPct(c);
      add('year', yk, '', ov); add('ks', kk, '', ov);
      Object.keys(c.subjects || {}).forEach(function (k) { var x = c.subjects[k]; if (rankedSub(x)) { add('year', yk, k, x.pct); add('ks', kk, k, x.pct); } });
    });
    var out = {};
    cards.forEach(function (c) {
      var yk = yearKey(c), kk = String(c.keyStage || ''), ov = overallPct(c), subjects = {};
      Object.keys(c.subjects || {}).forEach(function (k) { var x = c.subjects[k]; if (rankedSub(x)) subjects[k] = { year: pick('year', yk, k, x.pct), keyStage: pick('ks', kk, k, x.pct) }; });
      out[c.id] = { hidden: !!hidden, yearLabel: c.year != null ? 'Year ' + c.year : '', keyStageLabel: ksShort(c.keyStage) || 'Key Stage', year: pick('year', yk, '', ov), keyStage: pick('ks', kk, '', ov), subjects: subjects };
    });
    return out;
  }
  function ordinal(n) { var t = n % 100; return n + (t >= 11 && t <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th')); }
  function shownStanding(card, o) { var st = o && o.standing !== undefined ? o.standing : card.standing; return st && !st.hidden ? st : null; }
  function spreadHtml(g, pct) {
    var c = function (v) { return Math.max(0, Math.min(100, v)); };
    var tip = 'Group of ' + g.of + ': lowest ' + num(g.low) + '%, average ' + num(g.mean) + '%, highest ' + num(g.top) + '%. This mark: ' + num(pct) + '%.';
    return '<div class="rc-spread" title="' + esc(tip) + '" role="img" aria-label="' + esc(tip) + '"><span class="tr"></span><span class="rg" style="left:' + c(g.low) + '%;width:' + Math.max(1, c(g.top) - c(g.low)) + '%"></span><span class="mn" style="left:' + c(g.mean) + '%"></span><span class="me" style="left:' + c(pct) + '%"></span></div>';
  }
  function standingHtml(card, st) {
    var rows = subjectsOf(card).filter(function (x) { var z = st.subjects && st.subjects[x.key]; return z && (z.year || z.keyStage); });
    var tiles = [[st.yearLabel, st.year], [st.keyStageLabel, st.keyStage]].filter(function (t) { return t[0] && t[1]; });
    if (!rows.length && !tiles.length) return '';
    var h = '<div class="sec">PERFORMANCE IN CLASS</div>';
    if (tiles.length) h += '<div class="rc-st-tiles">' + tiles.map(function (t) {
      return '<div class="rc-st-tile"><small>OVERALL POSITION IN ' + esc(String(t[0]).toUpperCase()) + '</small><b>' + ordinal(t[1].position) + '<span>of ' + t[1].of + '</span></b><em>Group average ' + num(t[1].mean) + '% · highest ' + num(t[1].top) + '% · lowest ' + num(t[1].low) + '%</em></div>';
    }).join('') + '</div>';
    if (rows.length) h += '<div class="rc-scroll"><table class="rc-st-tbl"><thead><tr><th>SUBJECT</th><th>MARK</th><th>POSITION' + (st.yearLabel ? ' (' + esc(st.yearLabel.toUpperCase()) + ')' : '') + '</th><th style="min-width:150px">SPREAD IN THE GROUP</th><th>AVERAGE</th><th>IN ' + esc(String(st.keyStageLabel).toUpperCase()) + '</th></tr></thead><tbody>' +
      rows.map(function (x) {
        var z = st.subjects[x.key], g = z.year || z.keyStage, k = z.keyStage;
        return '<tr><td><b style="color:#245F5A">' + esc(x.subjectName) + '</b></td><td><b>' + num(x.pct) + '%</b></td><td>' + (g ? '<b>' + ordinal(g.position) + '</b> of ' + g.of : '–') + '</td><td>' + (g ? spreadHtml(g, x.pct) : '') + '</td><td>' + (g ? num(g.mean) + '%' : '–') + '</td><td style="color:#5A6E6A">' + (k ? ordinal(k.position) + ' of ' + k.of : '–') + '</td></tr>';
      }).join('') + '</tbody></table></div>';
    return h + '<div class="rc-st-note"><i class="fas fa-circle-info"></i> Positions are among the students in this report period; equal marks share a place. The bar runs from the lowest to the highest mark in the group, the line is the average and the dot is this mark. No other student is named.</div>';
  }

  function cardHtml(card, cycle, ink, o) {
    o = o || {};
    ink = ink || {};
    cycle = cycle || {};
    var ov = card.overall || {};
    var scale = SCALES[cycle.scale] || SCALES.letters;
    var span = cycle.from && cycle.to ? dayStr(cycle.from) + ' – ' + dayStr(cycle.to) : '';
    var cells = [['KEY STAGE', card.keyStage ? ksShort(card.keyStage) : ''], ['YEAR', card.year != null ? String(card.year) : ''], ['BOARD', (card.boards || []).map(function (b) { return BOARDS[b] || b; }).join(' / ')], [cycle.examType && cycle.examType !== 'all' ? cycle.examType.toUpperCase() + ' EXAMS' : 'EXAMS', span]]
      .filter(function (c) { return c[1]; });
    var h = '<div class="rc-card">' +
      '<div class="hd"><span class="dot"></span><div class="crest"><img src="' + LOGO + '" alt="Paisley Studio" data-fallback="' + LOGO_OLD + '" onerror="this.onerror=null;this.src=this.dataset.fallback"></div><div class="ti"><div class="k">PAISLEY STUDIO · OFFICE OF THE PRINCIPAL</div><h2>STUDENT REPORT CARD</h2><div class="c">' + esc(card.cycleTitle || cycle.title || 'Report card') + '</div><div class="d">' + esc([card.term || cycle.term, card.academicYear || cycle.academicYear].filter(Boolean).join('  ·  ')) + '</div></div></div>' +
      '<div class="stripe"></div><div class="in">' +
      '<div class="who"><div class="av">' + esc(initials(card.studentName)) + '</div><div class="l"><small>STUDENT</small><h3>' + esc(card.studentName || 'Student') + '</h3><div class="cells">' + cells.map(function (c) { return '<div><span>' + esc(c[0]) + '</span>' + esc(c[1]) + '</div>'; }).join('') + '</div></div>' +
      '<div class="ovr"><small>OVERALL</small><b>' + (ov.pct != null ? Math.round(ov.pct) + '%' : '–') + '</b><span>' + (ov.grade ? 'Grade ' + esc(ov.grade) + ' · ' + descriptor(ov.pct) : 'No marks yet') + '</span></div></div>' +
      '<div class="sec">SUBJECT RESULTS AND TUTOR COMMENTS</div>';
    var stn = shownStanding(card, o);
    subjectsOf(card).forEach(function (s) {
      var mine = o.mine && o.mine.indexOf(s.key) !== -1;
      var sz = stn && stn.subjects && stn.subjects[s.key], sg = sz && (sz.year || sz.keyStage);
      var si = ink[s.key] || {};
      var papers = s.markState === 'manual' ? '<span class="man">Score entered by the tutor</span><br>No exam was set in this period' :
        ((s.exams || []).map(function (e) { return esc(e.title) + ': ' + (e.score != null ? num(e.score) + ' / ' + num(e.max) : '<span style="color:#B7791F;font-weight:700">not graded</span>'); }).join('<br>') || '<span style="color:#5A6E6A">No exam in this period</span>');
      var gd = s.absent ? '<div class="gd abs">ABS</div>' : (s.grade ? '<div class="gd">' + esc(s.grade) + '</div>' : '<div class="gd na">' + (s.markState === 'ungraded' ? 'TBC' : '–') + '</div>');
      var pc = s.absent ? '<b>Did not sit</b>' : '<b>' + (s.pct != null ? num(s.pct) + '%' : '–') + '</b><small>' + (s.score != null ? num(s.score) + ' / ' + num(s.max) : (s.markState === 'none' ? 'No exam' : 'Awaiting grade')) + '</small>' +
        (sg && sg.of > 1 ? '<span class="pos" title="Position in ' + esc(sz.year ? stn.yearLabel : stn.keyStageLabel) + ', group average ' + num(sg.mean) + '%"><i class="fas fa-ranking-star"></i> ' + ordinal(sg.position) + ' of ' + sg.of + '</span>' : '');
      var submitted = s.state === 'submitted';
      var showText = submitted || mine || o.showDrafts;
      var cm = s.absent && showText ? '<div class="abs">Did not sit this exam.</div>' : '';
      if (showText && s.comment) cm += '<p>' + esc(s.comment) + '</p>';
      if (showText && s.hasCommentInk && si.commentInk) cm += '<img src="' + si.commentInk + '" alt="Handwritten comment">';
      if (!cm) cm = '<div class="wait">' + (s.tutorName ? 'Waiting for ' + esc(s.tutorName) + '’s comment' : 'Waiting for the tutor’s comment') + '</div>';
      var sig = (showText && s.hasSignature && si.signature) ? '<img src="' + si.signature + '" alt="Signature">' : '';
      h += '<div class="sb' + (mine ? ' mine' : '') + '" data-sk="' + esc(s.key) + '">' + (mine ? '<span class="ribbon">YOUR SUBJECT</span>' : '') +
        '<div class="h"><div class="n"><b>' + esc(s.subjectName) + '</b><small>' + esc([BOARDS[s.board] || '', s.tutorName ? 'Tutor: ' + s.tutorName : 'No tutor assigned'].filter(Boolean).join('  |  ')) + '</small></div>' +
        '<div class="p">' + papers + '</div><div class="pc">' + pc + '</div>' + gd + '</div>' +
        '<div class="bd"><div class="cm"><small>TUTOR’S COMMENT</small>' + cm + '</div><div><div class="sg">' + sig + '</div><div class="sgn">' + esc(submitted ? (s.submittedByName || s.tutorName || '') + (s.submittedAt ? ' · ' + fmtDate(toDate(s.submittedAt)) : '') : (s.state === 'draft' ? 'Saved, not submitted yet' : 'Not signed yet')) + '</div></div></div></div>';
    });
    if (stn) h += standingHtml(card, stn);
    h += '<div class="sec">GRADING KEY</div><div class="key">' + scale.map(function (g, i) {
      var hi = i === 0 ? 100 : scale[i - 1][1] - 1;
      return '<div><b>' + esc(g[0]) + '</b><small>' + (g[1] === 0 ? 'below ' + scale[i - 1][1] + '%' : g[1] + '–' + hi + '%') + '</small></div>';
    }).join('') + '</div>';
    var p = card.principal || {};
    var pi = ink.principal || {};
    var pSig = o.principalSig !== undefined ? o.principalSig : (p.signed ? pi.signature : null);
    h += '<div class="sec">PRINCIPAL’S REMARKS</div><div class="pr"><div>' +
      (p.remarks ? '<p>' + esc(p.remarks) + '</p>' : '<p class="wait">' + (o.principalEdit ? 'The Principal’s remarks appear here.' : '') + '</p>') +
      '<div class="ln">' + (pSig ? '<img src="' + pSig + '" alt="Principal’s signature">' : '') + '</div>' +
      '<div class="nm">' + esc((p.name || cycle.principalName || 'Sir Anthony Ngari') + ', ' + (p.title || cycle.principalTitle || 'Principal')) + '</div>' +
      (p.signedAt ? '<div class="dt">Signed ' + esc(fmtDate(toDate(p.signedAt))) + '</div>' : '') + '</div>' +
      '<div class="rc-stamp-slot" data-stamp>' + (p.stamped ? stampSvg(p.stampDate || todayStr(), o.engrave) : '<div class="wait">SCHOOL STAMP</div>') + '</div></div>' +
      (cycle.nextTermBegins ? '<div class="nt"><i class="fas fa-calendar-day"></i> Next term begins: ' + esc(longDay(cycle.nextTermBegins)) + '</div>' : '') +
      '</div><div class="ft"><span><b>Paisley Studio</b> · paisleystudio.online</span><span>' + (card.releasedAt ? 'Issued ' + esc(fmtDate(toDate(card.releasedAt))) : (card.released ? '' : 'Preview: not released yet')) + '</span></div></div>';
    return h;
  }

  /* ---------------------------------------------------------- signature / handwriting pad */
  function Pad(box, o) {
    o = o || {};
    box.classList.add('rc-pad'); if (o.lined) box.classList.add('lined');
    box.style.height = (o.height || 150) + 'px';
    box.innerHTML = '<canvas></canvas>' + (o.base ? '<div class="base"></div>' : '') + '<div class="ph"><i class="fas fa-' + (o.icon || 'signature') + '"></i> ' + esc(o.placeholder || 'Sign here with your finger, pen or mouse') + '</div>';
    var cv = box.querySelector('canvas'), ctx = null, ratio = 1, drawing = false, pts = [], dirty = false, w = 0, h = 0, src = null;
    function setup() {
      var r = box.getBoundingClientRect();
      if (!r.width) return;
      var keep = src ? null : (dirty && ctx ? cv.toDataURL('image/png') : null);
      ratio = Math.max(1, Math.min(2.5, global.devicePixelRatio || 1));
      w = r.width; h = r.height;
      cv.width = Math.round(w * ratio); cv.height = Math.round(h * ratio);
      ctx = cv.getContext('2d'); ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = o.color || '#17264a'; ctx.fillStyle = o.color || '#17264a';
      if (src) draw(src); else if (keep) draw(keep, true);
    }
    function pos(e) { var r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, t: Date.now(), p: e.pressure && e.pointerType === 'pen' ? e.pressure : 0.5 }; }
    function widthFor(a, b) {
      var d = Math.hypot(b.x - a.x, b.y - a.y), dt = Math.max(1, b.t - a.t), v = d / dt;
      var base = (o.width || 2.6) * (0.6 + b.p * 0.8);
      return Math.max(1.1, Math.min(base * 1.4, base - v * 0.9));
    }
    cv.addEventListener('pointerdown', function (e) {
      if (!ctx) setup(); if (!ctx) return;
      e.preventDefault(); cv.setPointerCapture(e.pointerId);
      drawing = true; pts = [pos(e)]; src = null;
      ctx.beginPath(); ctx.arc(pts[0].x, pts[0].y, (o.width || 2.6) / 2, 0, Math.PI * 2); ctx.fill();
      mark();
    });
    cv.addEventListener('pointermove', function (e) {
      if (!drawing) return;
      e.preventDefault();
      var p = pos(e); pts.push(p);
      if (pts.length < 3) return;
      var a = pts[pts.length - 3], b = pts[pts.length - 2], c = pts[pts.length - 1];
      var m1 = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, m2 = { x: (b.x + c.x) / 2, y: (b.y + c.y) / 2 };
      ctx.lineWidth = widthFor(b, c);
      ctx.beginPath(); ctx.moveTo(m1.x, m1.y); ctx.quadraticCurveTo(b.x, b.y, m2.x, m2.y); ctx.stroke();
    });
    function end() { if (!drawing) return; drawing = false; pts = []; if (o.onChange) o.onChange(); }
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end); cv.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') end(); });
    function mark() { dirty = true; box.classList.add('has'); }
    function draw(url, raw) {
      return new Promise(function (res) {
        var img = new Image();
        img.onload = function () {
          if (!ctx) setup(); if (!ctx) return res();
          if (raw) { ctx.drawImage(img, 0, 0, w, h); }
          else {
            var s = Math.min((w - 16) / img.width, (h - 12) / img.height, 1.6);
            var dw = img.width * s, dh = img.height * s;
            ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
          }
          mark(); res();
        };
        img.onerror = function () { res(); };
        img.src = url;
      });
    }
    /* Trimmed to the ink and kept small: at most 640 x 220 for a signature, 900 x 320 for a comment. */
    function data() {
      if (src) return src;
      if (!dirty || !ctx) return null;
      var W0 = cv.width, H0 = cv.height, px = ctx.getImageData(0, 0, W0, H0).data;
      var x0 = W0, y0 = H0, x1 = -1, y1 = -1;
      for (var y = 0; y < H0; y += 2) for (var x = 0; x < W0; x += 2) {
        if (px[(y * W0 + x) * 4 + 3] > 16) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      }
      if (x1 < 0) return null;
      var pad = Math.round(6 * ratio);
      x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(W0, x1 + pad); y1 = Math.min(H0, y1 + pad);
      var cw = x1 - x0, ch = y1 - y0;
      var maxW = o.maxW || 640, maxH = o.maxH || 220, s = Math.min(1, maxW / cw, maxH / ch);
      var out = document.createElement('canvas'); out.width = Math.max(1, Math.round(cw * s)); out.height = Math.max(1, Math.round(ch * s));
      out.getContext('2d').drawImage(cv, x0, y0, cw, ch, 0, 0, out.width, out.height);
      return out.toDataURL('image/png');
    }
    function wipe() { if (ctx) ctx.clearRect(0, 0, w, h); dirty = false; src = null; box.classList.remove('has'); }
    function clear() { wipe(); if (o.onChange) o.onChange(); }
    var ro = global.ResizeObserver ? new ResizeObserver(function () { setup(); }) : null;
    if (ro) ro.observe(box); else setTimeout(setup, 50);
    setTimeout(setup, 30);
    return { data: data, clear: clear, set: function (url) { wipe(); if (url) { src = url; dirty = true; box.classList.add('has'); } return url ? draw(url) : Promise.resolve(); }, empty: function () { return !dirty; }, destroy: function () { if (ro) ro.disconnect(); } };
  }

  /* ---------------------------------------------------------- sheet (full-screen) */
  function sheet(o) {
    style();
    var ov = document.createElement('div'); ov.className = 'rc-ov';
    ov.innerHTML = '<div class="rc-sheet" role="dialog" aria-modal="true"><div class="rc-sheet-h"><div class="t"></div><div class="tools" style="display:flex;gap:.4rem;flex-wrap:wrap"></div><button type="button" class="rc-btn sm ghost" data-x="close" aria-label="Close"><i class="fas fa-xmark"></i> Close</button></div><div class="rc-sheet-b"></div></div>';
    document.body.appendChild(ov);
    var prevOverflow = document.body.style.overflow; document.body.style.overflow = 'hidden';
    var api = {
      el: ov, head: ov.querySelector('.t'), tools: ov.querySelector('.tools'), body: ov.querySelector('.rc-sheet-b'),
      close: function () { if (o && o.beforeClose && o.beforeClose() === false) return; ov.remove(); document.body.style.overflow = prevOverflow; document.removeEventListener('keydown', onKey); if (o && o.onClose) o.onClose(); }
    };
    function onKey(e) { if (e.key === 'Escape') api.close(); }
    document.addEventListener('keydown', onKey);
    ov.querySelector('[data-x="close"]').onclick = function () { api.close(); };
    return api;
  }
  /* A small modal for forms. */
  function modal(title, bodyHtml, footHtml, wide) {
    style();
    var ov = document.createElement('div'); ov.className = 'rc-ov'; ov.style.alignItems = 'flex-start'; ov.style.padding = '4vh 1rem'; ov.style.overflow = 'auto';
    ov.innerHTML = '<div class="rc-sheet rc" style="width:min(' + (wide ? 860 : 620) + 'px,100%);display:block;gap:0"><div class="rc-sheet-h"><div class="t"><b>' + esc(title) + '</b></div><button type="button" class="rc-btn sm ghost" data-x="close"><i class="fas fa-xmark"></i></button></div>' +
      '<div class="mb" style="padding:1rem;display:grid;gap:.8rem">' + bodyHtml + '</div><div class="mf" style="padding:.8rem 1rem;border-top:1px solid rgba(38,51,49,.1);display:flex;gap:.5rem;justify-content:flex-end;flex-wrap:wrap;background:#fff;align-items:center">' + (footHtml || '') + '</div></div>';
    document.body.appendChild(ov);
    var api = { el: ov, body: ov.querySelector('.mb'), foot: ov.querySelector('.mf'), close: function () { ov.remove(); } };
    ov.querySelector('[data-x="close"]').onclick = api.close;
    return api;
  }

  /* ---------------------------------------------------------- subject editor (tutor, or desk for a tutor) */
  /* Unsaved work is kept on this device until the server has it, so a reload, a dropped
     connection or a deploy never loses a tutor's comment. */
  function bkKey(uid, cardId, key) { return 'pz-rc-unsaved:' + uid + ':' + cardId + ':' + key; }
  function bkGet(k) { try { return JSON.parse(global.localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function bkSet(k, v) { try { global.localStorage.setItem(k, JSON.stringify(v)); } catch (e) { try { v.commentInk = null; global.localStorage.setItem(k, JSON.stringify(v)); } catch (e2) {} } }
  function bkDel(k) { try { global.localStorage.removeItem(k); } catch (e) {} }
  function gradeFor(pct, scale) { if (pct == null || !isFinite(pct)) return ''; var s = SCALES[scale] || SCALES.letters; for (var i = 0; i < s.length; i++) if (pct >= s[i][1]) return s[i][0]; return s[s.length - 1][0]; }
  function subjectEditor(host, ctx) {
    /* ctx: { card, key, who: {uid,name,role}, ink, sig (signature to start with), sigFrom ('own'|'card'|'saved'), scale,
              openMine: [keys of this person's subjects still open on the card, in order], onOpenExams, onSaved(action, result), onPreview(key, draft) } */
    var s = ctx.card.subjects[ctx.key];
    var first = String(ctx.card.studentName || 'this student').split(' ')[0];
    var principalSigned = !!(ctx.card.principal && ctx.card.principal.signed);
    var deskFor = ctx.who.role === 'admin' && s.tutorId !== ctx.who.uid;
    var mode = s.hasCommentInk && !s.comment ? 'hand' : 'type';
    var open = (ctx.openMine || []).filter(function (k) { return k !== ctx.key; });
    var many = !deskFor && open.length > 0;
    host.innerHTML = '';
    var wrap = document.createElement('div'); wrap.style.display = 'grid'; wrap.style.gap = '.7rem'; host.appendChild(wrap);

    function marksHtml(x) {
      var g = x.absent ? '<div class="g">ABS</div>' : (x.grade ? '<div class="g">' + esc(x.grade) + '</div>' : '<div class="g na">' + (x.markState === 'ungraded' ? 'TBC' : 'N/A') + '</div>');
      var line = x.absent ? '<b>Did not sit the exam</b>' : (x.pct != null ? '<b>' + num(x.pct) + '%</b> <small>' + num(x.score) + ' / ' + num(x.max) + ' · ' + descriptor(x.pct) + (x.markState === 'manual' ? ' · entered by hand' : '') + '</small>' : '<b>' + (x.markState === 'none' ? 'No exam in this period' : 'Not graded yet') + '</b>');
      var papers = (x.exams || []).map(function (e) { return '<div><i class="fas fa-file-lines" style="color:#55BFB3;margin-right:.3rem"></i>' + esc(e.title) + ': ' + (e.score != null ? num(e.score) + ' / ' + num(e.max) : '<b style="color:#B7791F">not graded</b>') + '</div>'; }).join('');
      var warn = '';
      if (x.markState === 'ungraded' && !x.absent) {
        warn = '<div class="rc-note warn"><i class="fas fa-triangle-exclamation"></i><div><b>Grade ' + esc(first) + '’s paper first.</b> ' +
          (deskFor ? 'The tutor has not graded this paper yet.' : 'Open the Exams panel, mark ' + esc(first) + '’s paper and save the grade: it appears here by itself.') +
          (ctx.onOpenExams ? '<div style="margin-top:.45rem"><button type="button" class="rc-btn sm" data-goexams><i class="fas fa-file-pen"></i> Go to the Exams panel</button></div>' : '') + '</div></div>';
      } else if (x.markState === 'marked') {
        warn = '<div class="rc-note ok"><i class="fas fa-circle-check"></i><div>' + (ctx.who.role === 'admin' ? 'Marks taken from the graded exams. A grade changed in the Exams panel updates here.' : 'Marks taken from the exams you graded. Change a grade in the Exams panel and it updates here.') + '</div></div>';
      }
      return '<div class="rc-mark">' + g + '<div style="min-width:0">' + line + '<div class="rc-papers">' + papers + '</div></div></div>' + warn;
    }

    if (s.state === 'submitted') {
      wrap.innerHTML = '<div class="rc-mark-host">' + marksHtml(s) + '</div>' +
        '<div class="rc-done-box"><i class="fas fa-circle-check"></i><div><b>Submitted for review</b><div style="font-size:.76rem;color:#5A6E6A">' + esc((s.submittedByName || '') + (s.submittedAt ? ' · ' + fmtDate(toDate(s.submittedAt)) : '')) + (s.deskFilled ? ' · completed by the Studio Desk' : '') + '</div></div></div>' +
        (principalSigned && ctx.who.role !== 'admin' ? '<div class="rc-note"><i class="fas fa-lock"></i><div>The Principal has signed this report card. Ask the Studio Desk if something must change.</div></div>' :
          '<div style="display:flex;gap:.4rem;flex-wrap:wrap">' + (ctx.who.role === 'admin' ? '<button type="button" class="rc-btn sm" data-return><i class="fas fa-rotate-left"></i> Send back to the tutor</button>' : '<button type="button" class="rc-btn sm" data-withdraw><i class="fas fa-pen"></i> Edit my comment</button>') + '</div>');
      var wd = wrap.querySelector('[data-withdraw]'), rt = wrap.querySelector('[data-return]');
      if (wd) wd.onclick = function () { act('withdraw', wd); };
      if (rt) rt.onclick = function () { confirmBox('Send ' + s.subjectName + ' back to ' + (s.tutorName || 'the tutor') + ' to change? The Principal’s signature on this card is removed until it is submitted again.', { confirmLabel: 'Send back' }).then(function (ok) { if (ok) act('return', rt); }); };
      return { refresh: function (next) { var m = wrap.querySelector('.rc-mark-host'); if (m) m.innerHTML = marksHtml(next); }, dirty: function () { return false; } };
    }

    var canManual = s.markState === 'none' || s.markState === 'manual';
    var nextName = open.length ? (ctx.card.subjects[open[0]] || {}).subjectName : '';
    wrap.innerHTML =
      '<div data-restored></div><div class="rc-mark-host">' + marksHtml(s) + '</div>' +
      (canManual ? '<div class="rc-manual" data-manualbox><div class="t"><i class="fas fa-calculator"></i><div><b>No exam was set for ' + esc(first) + ' in ' + esc(s.subjectName) + '.</b><small>Type the score from your own assessment and the grade is worked out for you. Leave it empty to report without a mark.</small></div></div>' +
        '<div class="row"><label>Score<input type="number" inputmode="decimal" min="0" step="0.5" data-mscore value="' + (s.manualScore != null ? esc(s.manualScore) : '') + '" placeholder="e.g. 72"></label><span class="of">out of</span><label>Total<input type="number" inputmode="decimal" min="1" step="1" data-mmax value="' + esc(s.manualMax != null ? s.manualMax : 100) + '"></label>' +
        '<div class="res" data-mres></div></div><div class="rc-count" data-merr style="text-align:left"></div></div>' : '') +
      (s.markState !== 'marked' ? '<label class="rc-check" data-absentrow><input type="checkbox" data-absent' + (s.absent ? ' checked' : '') + '> ' + esc(first) + ' did not sit the exam <small style="font-weight:600;color:#5A6E6A">(Save takes this subject off the card)</small></label>' : '') +
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:.5rem;flex-wrap:wrap"><b style="font-size:.84rem;color:#245F5A">Your comment <span style="color:#C0392B">*</span></b>' +
      '<div class="rc-seg" data-mode><button type="button" data-m="type"><i class="fas fa-keyboard"></i> Type</button><button type="button" data-m="hand"><i class="fas fa-pen-nib"></i> Handwrite</button></div></div>' +
      '<div data-type><textarea class="rc-ta" maxlength="1200" placeholder="How has ' + esc(first) + ' done in ' + esc(s.subjectName) + ' this term? What went well, and what should ' + esc(first) + ' work on next?">' + esc(s.comment || '') + '</textarea><div class="rc-count"></div></div>' +
      '<div data-hand hidden><div data-cpad></div><div class="rc-pad-tools" style="margin-top:.35rem"><span class="grow" style="font-size:.74rem;color:#5A6E6A">Write with a stylus or finger. It prints on the report card as you write it.</span><button type="button" class="rc-btn sm ghost" data-cclear><i class="fas fa-eraser"></i> Clear</button></div></div>' +
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:.5rem;flex-wrap:wrap"><b style="font-size:.84rem;color:#245F5A">Your signature <span style="color:#C0392B">*</span></b><span data-signote></span></div>' +
      '<div data-spad></div>' +
      '<div class="rc-pad-tools"><label class="rc-check" style="font-size:.76rem"><input type="checkbox" data-remember checked> Remember my signature for every student</label><span class="grow"></span><button type="button" class="rc-btn sm ghost" data-sclear><i class="fas fa-eraser"></i> Sign again</button></div>' +
      (many ? '<div class="rc-note" style="font-size:.76rem"><i class="fas fa-signature"></i><div>Sign once: your signature goes on all ' + (open.length + 1) + ' of your subjects on ' + esc(first) + '’s report card.</div></div>' : '') +
      '<div class="rc-err" style="color:#C0392B;font-size:.8rem;font-weight:700;min-height:1em" aria-live="polite"></div>' +
      '<div class="rc-acts"><button type="button" class="rc-btn" data-draft><i class="fas fa-floppy-disk"></i> ' + (many ? 'Save and next: ' + esc(nextName) : 'Save') + '</button>' +
      '<button type="button" class="rc-btn pri" data-submit><i class="fas fa-paper-plane"></i> ' + (many ? 'Submit all ' + (open.length + 1) + ' subjects' : 'Submit for review') + '</button></div>';

    var ta = wrap.querySelector('textarea'), count = wrap.querySelector('[data-type] .rc-count'), err = wrap.querySelector('.rc-err');
    var ms = wrap.querySelector('[data-mscore]'), mm = wrap.querySelector('[data-mmax]'), mres = wrap.querySelector('[data-mres]'), merr = wrap.querySelector('[data-merr]');
    var changed = false;
    function setCount() { var n = ta.value.trim().length; count.textContent = n < 15 ? (15 - n) + ' more characters needed' : n + ' / 1200'; count.className = 'rc-count' + (n < 15 ? ' bad' : ''); }
    ta.oninput = function () { changed = true; setCount(); preview(); };
    setCount();
    var cpad = Pad(wrap.querySelector('[data-cpad]'), { height: 190, lined: true, icon: 'pen-nib', placeholder: 'Handwrite your comment here', maxW: 900, maxH: 320, width: 2.2, onChange: function () { changed = true; preview(); } });
    var spad = Pad(wrap.querySelector('[data-spad]'), { height: 130, base: true, placeholder: 'Sign here with your finger, pen or mouse', onChange: function () { changed = true; sigNote(false); preview(); } });
    var ink = ctx.ink || {};
    if (s.hasCommentInk && ink.commentInk) cpad.set(ink.commentInk);
    /* Sign once: this subject's own signature, else the one already on another of my subjects, else my saved one. */
    var startSig = (s.hasSignature && ink.signature) ? ink.signature : (ctx.sig || null);
    var autoSig = !!startSig && !(s.hasSignature && ink.signature);
    if (startSig) spad.set(startSig).then(function () { if (autoSig) preview(); });
    function sigNote(on) {
      var n = wrap.querySelector('[data-signote]'); if (!n) return;
      n.innerHTML = on ? '<span class="rc-chip ok"><i class="fas fa-circle-check"></i> ' + (ctx.sigFrom === 'card' ? 'Signed on your other subject' : 'Your saved signature') + '</span>' : '';
    }
    sigNote(autoSig);
    function manualVal() {
      if (!ms) return undefined;
      var a = ms.value.trim(), b = mm.value.trim();
      if (a === '') return s.markState === 'manual' ? null : undefined;
      return { score: Number(a), max: b === '' ? 100 : Number(b) };
    }
    function manualCheck() {
      if (!ms) return '';
      var v = manualVal();
      if (!v) return '';
      if (!isFinite(v.score) || v.score < 0) return 'Type the score as a number.';
      if (!isFinite(v.max) || v.max <= 0) return '"Total" must be above 0.';
      if (v.score > v.max) return 'The score cannot be more than ' + v.max + '.';
      return '';
    }
    function showManual() {
      if (!ms) return;
      var v = manualVal(), why = manualCheck();
      merr.textContent = why; merr.className = 'rc-count' + (why ? ' bad' : '');
      if (v && !why) { var pct = Math.round(v.score / v.max * 1000) / 10; mres.innerHTML = '<b>' + num(pct) + '%</b><span class="gb">' + esc(gradeFor(pct, ctx.scale)) + '</span><small>' + descriptor(pct) + '</small>'; }
      else mres.innerHTML = '<small>Grade appears here</small>';
      var abr = wrap.querySelector('[data-absentrow]'); if (abr) abr.style.display = (v && !why) ? 'none' : '';
    }
    if (ms) { ms.oninput = mm.oninput = function () { changed = true; showManual(); preview(); }; showManual(); }
    function setMode(m) {
      mode = m;
      [].forEach.call(wrap.querySelectorAll('[data-m]'), function (b) { b.classList.toggle('on', b.dataset.m === m); });
      wrap.querySelector('[data-type]').hidden = m !== 'type';
      wrap.querySelector('[data-hand]').hidden = m !== 'hand';
    }
    setMode(mode);
    [].forEach.call(wrap.querySelectorAll('[data-m]'), function (b) { b.onclick = function () { setMode(b.dataset.m); }; });
    wrap.querySelector('[data-cclear]').onclick = function () { cpad.clear(); };
    wrap.querySelector('[data-sclear]').onclick = function () { spad.clear(); sigNote(false); };
    var ab = wrap.querySelector('[data-absent]'); if (ab) ab.onchange = function () { changed = true; backup(); };
    var ge = wrap.querySelector('[data-goexams]'); if (ge) ge.onclick = function () { ctx.onOpenExams(ctx.card, s); };

    var pvTimer = null;
    function preview() {
      clearTimeout(pvTimer);
      pvTimer = setTimeout(function () {
        backup();
        if (!ctx.onPreview) return;
        var v = manualVal(), d = { comment: ta.value.trim(), commentInk: cpad.data(), signature: spad.data() };
        if (v !== undefined && !manualCheck()) { if (v) { var pct = Math.round(v.score / v.max * 1000) / 10; d.marks = { score: v.score, max: v.max, pct: pct, grade: gradeFor(pct, ctx.scale), markState: 'manual', exams: [] }; } else d.marks = { score: null, max: null, pct: null, grade: '', markState: 'none', exams: [] }; }
        ctx.onPreview(ctx.key, d);
      }, 250);
    }

    var BK = bkKey(ctx.who.uid, ctx.card.id, ctx.key);
    function backup() {
      if (!changed) return;
      bkSet(BK, { comment: ta.value, commentInk: cpad.data(), manualScore: ms ? ms.value : null, manualMax: mm ? mm.value : null, absent: ab ? ab.checked : null, mode: mode, at: Date.now() });
    }
    /* Bring back work this device kept that never reached the server. */
    (function restore() {
      var b = bkGet(BK); if (!b) return;
      var differs = (b.comment || '').trim() !== (s.comment || '').trim() || (!!b.commentInk && !s.hasCommentInk) ||
        (ms && String(b.manualScore || '') !== String(s.manualScore != null ? s.manualScore : '')) || (ab && b.absent != null && !!b.absent !== !!s.absent);
      if (!differs) { bkDel(BK); return; }
      ta.value = b.comment || ''; setCount();
      if (b.commentInk) cpad.set(b.commentInk);
      if (b.mode) setMode(b.mode);
      if (ms && b.manualScore != null) { ms.value = b.manualScore; if (b.manualMax) mm.value = b.manualMax; showManual(); }
      if (ab && b.absent != null) ab.checked = !!b.absent;
      changed = true;
      var box = wrap.querySelector('[data-restored]');
      box.innerHTML = '<div class="rc-note warn"><i class="fas fa-clock-rotate-left"></i><div><b>Your unsaved work is back.</b> This device kept what you wrote ' + esc(fmtDate(new Date(b.at || Date.now()))) + ' before it reached the server. Press <b>Save</b> to keep it.<div style="margin-top:.4rem"><button type="button" class="rc-btn sm ghost" data-discard><i class="fas fa-trash-can"></i> Discard it</button></div></div></div>';
      box.querySelector('[data-discard]').onclick = function () { bkDel(BK); changed = false; ta.value = s.comment || ''; setCount(); cpad.set(s.hasCommentInk && ink.commentInk ? ink.commentInk : null); if (ms) { ms.value = s.manualScore != null ? s.manualScore : ''; mm.value = s.manualMax != null ? s.manualMax : 100; showManual(); } if (ab) ab.checked = !!s.absent; box.innerHTML = ''; preview(); };
      preview();
    })();
    function gather() {
      var hand = cpad.data();
      var d = {
        cardId: ctx.card.id, subjectKey: ctx.key,
        comment: ta.value.trim(), commentInk: hand || null, signature: spad.data() || null,
        absent: ab && ab.closest('[data-absentrow]').style.display !== 'none' ? ab.checked : false, remember: wrap.querySelector('[data-remember]').checked
      };
      var v = manualVal(); if (v !== undefined) d.manual = v;
      return d;
    }
    function act(action, btn) {
      var d = action === 'draft' || action === 'submit' ? gather() : { cardId: ctx.card.id, subjectKey: ctx.key };
      if (action === 'draft' || action === 'submit') {
        var mw = manualCheck(); if (mw) { if (err) err.textContent = mw; return; }
      }
      if (action === 'submit') {
        d.all = true;
        var local = '';
        if (!many) {
          if (s.markState === 'ungraded' && !d.absent) local = 'Grade ' + first + '’s ' + s.subjectName + ' paper in the Exams panel first, or tick "did not sit".';
          else if (d.comment.length < 15 && !d.commentInk) local = 'Write your comment for ' + first + ' (at least 15 characters), or handwrite it.';
          else if (!d.signature) local = 'Sign in the signature box.';
        } else if (!d.signature) local = 'Sign in the signature box: it goes on all your subjects.';
        if (local) { if (err) err.textContent = local; return; }
      }
      if (err) err.textContent = '';
      var old = btn.innerHTML; btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> ' + (action === 'submit' ? 'Submitting…' : 'Saving…');
      if (action === 'draft' || action === 'submit') { changed = true; backup(); }
      call('saveSubject', Object.assign({ step: action }, d)).then(function (r) {
        changed = false; bkDel(BK);
        if (r && r.dropped) toast(s.subjectName + ' taken off ' + first + '’s report card: did not sit.' + (r.removedCard ? ' Nothing else was left, so the card is gone.' : ''));
        else if (action === 'submit') {
          var n = (r.submitted || []).length;
          toast(n > 1 ? n + ' subjects submitted for ' + first + '.' : s.subjectName + ' submitted for ' + first + '.');
        } else if (action === 'draft') toast(many ? s.subjectName + ' saved. Now ' + nextName + '.' : s.subjectName + ' saved.');
        if (ctx.onSaved) ctx.onSaved(action, r || {}, d);
      }).catch(function (e) {
        if (err) err.textContent = errText(e); else alertBox(errText(e), 'Report card', 'error');
      }).then(function () { if (document.body.contains(btn)) { btn.disabled = false; btn.innerHTML = old; } });
    }
    wrap.querySelector('[data-draft]').onclick = function () { act('draft', this); };
    wrap.querySelector('[data-submit]').onclick = function () { act('submit', this); };
    return {
      refresh: function (next) {
        s = next; var m = wrap.querySelector('.rc-mark-host');
        if (m) { m.innerHTML = marksHtml(next); var g2 = m.querySelector('[data-goexams]'); if (g2) g2.onclick = function () { ctx.onOpenExams(ctx.card, next); }; }
      },
      marksChanged: function (next) { return (next.markState === 'none' || next.markState === 'manual') !== canManual; },
      dirty: function () { return changed; },
      destroy: function () { cpad.destroy(); spad.destroy(); }
    };
  }

  /* ---------------------------------------------------------- open one card (tutor or desk) */
  function openCard(o) {
    /* o: { list: [card], index, who, cycle, savedSig(), onOpenExams, mineOf(card) } */
    var S = { i: o.index, card: null, ink: {}, editors: {}, unsub: null, tab: null, drafts: {}, engrave: false };
    var sh = sheet({
      beforeClose: function () {
        var dirty = Object.keys(S.editors).some(function (k) { return S.editors[k] && S.editors[k].dirty(); });
        if (dirty && !global.confirm('You have changes that are not saved. Close anyway? (This device keeps a copy and offers it back next time.)')) return false;
        stop(); global.removeEventListener('beforeunload', onUnload);
      }
    });
    sh.el.classList.add('rc');
    /* Leaving the page with unsaved work: the browser asks first (and the device copy stays). */
    function onUnload(e) { var dirty = Object.keys(S.editors).some(function (k) { return S.editors[k] && S.editors[k].dirty(); }); if (dirty) { e.preventDefault(); e.returnValue = ''; } }
    global.addEventListener('beforeunload', onUnload);
    function stop() { if (S.unsub) { S.unsub(); S.unsub = null; } Object.keys(S.editors).forEach(function (k) { if (S.editors[k] && S.editors[k].destroy) S.editors[k].destroy(); }); S.editors = {}; }
    function go(i) {
      var dirty = Object.keys(S.editors).some(function (k) { return S.editors[k] && S.editors[k].dirty(); });
      if (dirty && !global.confirm('You have changes that are not saved. Move on anyway?')) return;
      stop(); S.i = i; S.tab = null; S.drafts = {}; S.engrave = false; load();
    }
    function load() {
      var base = o.list[S.i];
      sh.head.innerHTML = '<b>' + esc(base.studentName) + '</b><small>' + esc([ksShort(base.keyStage), base.year != null ? 'Year ' + base.year : '', (S.i + 1) + ' of ' + o.list.length].filter(Boolean).join(' · ')) + '</small>';
      sh.tools.innerHTML = '<button type="button" class="rc-btn sm" data-prev' + (S.i ? '' : ' disabled') + '><i class="fas fa-chevron-left"></i> Previous</button><button type="button" class="rc-btn sm" data-next' + (S.i < o.list.length - 1 ? '' : ' disabled') + '>Next <i class="fas fa-chevron-right"></i></button><button type="button" class="rc-btn sm" data-pdf><i class="fas fa-file-pdf"></i> PDF preview</button>';
      sh.tools.querySelector('[data-prev]').onclick = function () { if (S.i) go(S.i - 1); };
      sh.tools.querySelector('[data-next]').onclick = function () { if (S.i < o.list.length - 1) go(S.i + 1); };
      sh.tools.querySelector('[data-pdf]').onclick = function () { downloadPdf(base.id, this); };
      sh.body.innerHTML = '<div class="rc-paperwrap"><div class="rc-empty" style="border:0"><i class="fas fa-spinner fa-spin"></i>Opening the report card…</div></div><div class="rc-side"></div>';
      /* Pull the latest marks first (quietly); the live listener shows the result. */
      call('refresh', { cardId: base.id }).catch(function () {});
      loadInk(base.id).then(function (ink) {
        S.ink = ink;
        S.unsub = FS().collection('reportCards').doc(base.id).onSnapshot(function (d) {
          if (!d.exists) return;
          var first = !S.card;
          S.card = Object.assign({ id: d.id }, d.data());
          o.list[S.i] = S.card;
          if (first) renderSide(); else updateSide();
          renderPaper();
        }, function (e) { sh.body.innerHTML = '<div class="rc-empty"><i class="fas fa-lock"></i>' + esc(errText(e)) + '</div>'; });
      });
    }
    function renderPaper() {
      var mine = (o.highlightOf || o.mineOf)(S.card);
      var ink = {}; Object.keys(S.ink || {}).forEach(function (k) { ink[k] = Object.assign({}, S.ink[k]); });
      var card = Object.assign({}, S.card, { subjects: {}, principal: Object.assign({}, S.card.principal || {}) });
      Object.keys(S.card.subjects || {}).forEach(function (k) { card.subjects[k] = Object.assign({}, S.card.subjects[k]); });
      Object.keys(S.drafts).forEach(function (k) {
        var dft = S.drafts[k]; if (!card.subjects[k] || card.subjects[k].state === 'submitted') return;
        card.subjects[k].comment = dft.comment; card.subjects[k].hasCommentInk = !!dft.commentInk; card.subjects[k].hasSignature = !!dft.signature;
        if (dft.marks) Object.assign(card.subjects[k], dft.marks, { absent: dft.marks.markState === 'manual' ? false : card.subjects[k].absent });
        ink[k] = { commentInk: dft.commentInk, signature: dft.signature };
      });
      var pdraft = S.drafts.principal;
      if (pdraft) { card.principal = Object.assign({}, card.principal, { remarks: pdraft.remarks }); }
      var host = sh.body.querySelector('.rc-paperwrap');
      var top = sh.body.scrollTop;
      host.innerHTML = cardHtml(card, o.cycle, ink, { standing: o.standingOf ? o.standingOf(S.card) : undefined, mine: mine, showDrafts: o.who.role === 'admin', principalEdit: o.who.role === 'admin', principalSig: pdraft ? pdraft.signature : undefined, engrave: S.engrave });
      S.engrave = false;
      sh.body.scrollTop = top;
      if (S.tab) { var f = host.querySelector('[data-sk="' + S.tab + '"]'); if (f) f.classList.add('focus'); }
    }
    function sideSubjects() {
      var mine = o.mineOf(S.card);
      return subjectsOf(S.card).filter(function (x) { return mine.indexOf(x.key) !== -1; });
    }
    function renderSide() {
      var side = sh.body.querySelector('.rc-side');
      var subs = sideSubjects();
      var h = '';
      if (o.who.role === 'admin') h += '<div class="rc-panel" data-principal></div>';
      if (subs.length) {
        if (!S.tab) { var open = subs.filter(function (x) { return x.state !== 'submitted'; })[0]; S.tab = (open || subs[0]).key; }
        h += '<div class="rc-panel"><h4><i class="fas fa-pen-to-square" style="color:#55BFB3"></i> ' + (o.who.role === 'admin' ? 'Subjects (send back, or complete for a tutor)' : 'Your part') + '<span class="r" data-progress></span></h4>' +
          (subs.length > 1 ? '<div class="rc-tabs" data-tabs></div>' : '') + '<div data-editor></div></div>';
      }
      side.innerHTML = h || '<div class="rc-empty"><i class="fas fa-circle-info"></i>None of the subjects on this card are yours.</div>';
      if (subs.length) mountEditor();
      if (o.who.role === 'admin') principalPanel(side.querySelector('[data-principal]'));
      updateSide();
    }
    function tabsHtml() {
      return sideSubjects().map(function (x) {
        var ic = x.state === 'submitted' ? 'circle-check' : (x.markState === 'ungraded' && !x.absent ? 'triangle-exclamation' : (x.state === 'draft' ? 'pen' : 'circle'));
        var col = x.state === 'submitted' ? '#2EB872' : (x.markState === 'ungraded' && !x.absent ? '#E67E22' : '#9fb1ad');
        return '<button type="button" class="rc-btn sm' + (x.key === S.tab ? ' pri' : '') + '" data-tab="' + esc(x.key) + '"><i class="fas fa-' + ic + '" style="color:' + (x.key === S.tab ? '#fff' : col) + '"></i> ' + esc(x.subjectName) + '</button>';
      }).join('');
    }
    function updateSide() {
      var tabs = sh.body.querySelector('[data-tabs]');
      if (tabs) {
        tabs.innerHTML = tabsHtml();
        [].forEach.call(tabs.querySelectorAll('[data-tab]'), function (b) { b.onclick = function () {
          if (S.editors[S.tab] && S.editors[S.tab].dirty() && !global.confirm('Your changes to this subject are not saved. Switch anyway?')) return;
          S.tab = b.dataset.tab; mountEditor(); updateSide(); renderPaper();
          var f = sh.body.querySelector('.rc-paperwrap [data-sk="' + S.tab + '"]'); if (f && f.scrollIntoView) f.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }; });
      }
      var prog = sh.body.querySelector('[data-progress]');
      var subs = sideSubjects();
      if (prog) prog.innerHTML = '<span class="rc-chip ' + (subs.every(function (x) { return x.state === 'submitted'; }) ? 'ok' : 'grey') + '">' + subs.filter(function (x) { return x.state === 'submitted'; }).length + ' of ' + subs.length + ' done</span>';
      var ed = S.editors[S.tab], cur = S.card.subjects[S.tab];
      if (ed && cur) {
        if ((ed.state === 'submitted') !== (cur.state === 'submitted') || (!ed.dirty() && ed.marksChanged && ed.marksChanged(cur))) mountEditor(); else ed.refresh(cur);
      }
      var pp = sh.body.querySelector('[data-principal]');
      if (pp && pp._refresh) pp._refresh();
    }
    /* The tutor's subjects on this card still to submit, starting after the open one. */
    function openMine() {
      var keys = sideSubjects().filter(function (x) { return x.tutorId === o.who.uid && S.card.subjects[x.key].state !== 'submitted'; }).map(function (x) { return x.key; });
      var i = keys.indexOf(S.tab);
      return i === -1 ? keys : keys.slice(i + 1).concat(keys.slice(0, i));
    }
    /* Sign once: a signature already on another of my subjects here, else my saved one. */
    function sigFor() {
      var cur = S.card.subjects[S.tab] || {};
      if (cur.tutorId !== o.who.uid) return { sig: null };
      var k = Object.keys(S.card.subjects).filter(function (x) { var y = S.card.subjects[x]; return x !== S.tab && y.tutorId === o.who.uid && y.hasSignature && S.ink[x] && S.ink[x].signature; })[0];
      if (k) return { sig: S.ink[k].signature, from: 'card' };
      var sv = o.savedSig(); return sv ? { sig: sv, from: 'saved' } : { sig: null };
    }
    function mountEditor() {
      var host = sh.body.querySelector('[data-editor]'); if (!host || !S.tab) return;
      Object.keys(S.editors).forEach(function (k) { if (S.editors[k] && S.editors[k].destroy) S.editors[k].destroy(); });
      S.editors = {};
      delete S.drafts[S.tab];
      var sg = sigFor();
      var ed = subjectEditor(host, {
        card: S.card, key: S.tab, who: o.who, ink: S.ink[S.tab] || {}, sig: sg.sig, sigFrom: sg.from, scale: o.cycle && o.cycle.scale,
        openMine: openMine(), cycleExamType: o.cycle && o.cycle.examType,
        onOpenExams: o.onOpenExams ? function (card, s) { sh.close(); o.onOpenExams(card, s); } : null,
        onPreview: function (k, d) { S.drafts[k] = d; renderPaper(); },
        onSaved: function (action, r, sent) {
          if (sent && sent.remember && sent.signature && o.setSavedSig) o.setSavedSig(sent.signature);
          if (r && r.dropped) {
            /* Did not sit: the subject (or, with nothing left, the whole card) is gone. */
            if (r.removedCard) {
              o.list.splice(S.i, 1);
              if (!o.list.length) { sh.close(); return; }
              stop(); S.i = Math.min(S.i, o.list.length - 1); S.tab = null; S.drafts = {}; S.card = null; load();
              return;
            }
            delete S.card.subjects[S.tab]; delete S.drafts[S.tab]; S.tab = null;
            renderSide(); renderPaper();
            return;
          }
          loadInk(S.card.id).then(function (ink) {
            S.ink = ink; delete S.drafts[S.tab];
            if (action === 'draft') {
              /* Save moves on to the next of my subjects on this card that is still open. */
              var nx = openMine(); if (nx.length) S.tab = nx[0];
            } else if (action === 'submit') {
              var left = (r && r.left) || [];
              if (left.length) {
                S.tab = left[0].key;
                alertBox(((r.submitted || []).length ? (r.submitted.length + ' submitted. ') : '') + 'Still to finish on this card:\n' + left.map(function (l) { return '- ' + l.subjectName + ': ' + l.why; }).join('\n'), 'Almost there', 'info');
              } else if (o.autoNext) {
                /* every subject of mine is in: on to the next student who still needs me */
                var j = o.list.findIndex(function (c, idx) { return idx > S.i && o.isTodo(c); });
                if (j !== -1) { setTimeout(function () { go(j); }, 450); return; }
              }
            }
            mountEditor(); updateSide(); renderPaper();
          });
        }
      });
      ed.state = S.card.subjects[S.tab].state;
      S.editors[S.tab] = ed;
    }

    /* The Principal's part (desk only): remarks, signature, stamp. */
    function principalPanel(box) {
      var p = S.card.principal || {};
      var allIn = subjectsOf(S.card).every(function (x) { return x.state === 'submitted'; });
      var sig = null, ta = null, err = null, changed = false;
      function draw() {
        p = S.card.principal || {};
        allIn = subjectsOf(S.card).every(function (x) { return x.state === 'submitted'; });
        var left = subjectsOf(S.card).filter(function (x) { return x.state !== 'submitted'; });
        box.innerHTML = '<h4><i class="fas fa-user-tie" style="color:#C9A23F"></i> Principal · ' + esc((o.cycle && o.cycle.principalName) || 'Sir Anthony Ngari') + '<span class="r">' + (p.signed && p.stamped ? '<span class="rc-chip blue"><i class="fas fa-stamp"></i> Signed and stamped</span>' : (p.signed ? '<span class="rc-chip gold">Signed</span>' : '')) + '</span></h4>' +
          (allIn ? '' : '<div class="rc-note warn"><i class="fas fa-hourglass-half"></i><div>Waiting for ' + left.length + ' subject' + (left.length === 1 ? '' : 's') + ': ' + esc(left.map(function (x) { return x.subjectName + (x.tutorName ? ' (' + x.tutorName + ')' : ' (no tutor)'); }).join(', ')) + '. You can write remarks now; signing opens once every tutor has submitted.</div></div>') +
          '<div class="rc-f"><label for="rcRem">Remarks</label><textarea id="rcRem" class="rc-ta" maxlength="1200" placeholder="A short personal remark for ' + esc(String(S.card.studentName || '').split(' ')[0]) + '">' + esc(p.remarks || '') + '</textarea></div>' +
          '<b style="font-size:.84rem;color:#245F5A">Signature</b><div data-ppad></div>' +
          '<div class="rc-pad-tools">' + (o.savedSig() ? '<button type="button" class="rc-btn sm" data-usesig><i class="fas fa-signature"></i> Use my saved signature</button>' : '') + '<label class="rc-check" style="font-size:.76rem"><input type="checkbox" data-remember checked> Remember my signature</label><span class="grow"></span><button type="button" class="rc-btn sm ghost" data-clear><i class="fas fa-eraser"></i> Clear</button></div>' +
          '<div class="rc-err" style="color:#C0392B;font-size:.8rem;font-weight:700;min-height:1em"></div>' +
          '<div style="display:flex;gap:.45rem;flex-wrap:wrap;justify-content:flex-end">' +
          '<button type="button" class="rc-btn" data-save><i class="fas fa-floppy-disk"></i> Save remarks</button>' +
          (p.signed && p.stamped ? '<button type="button" class="rc-btn danger" data-unsign><i class="fas fa-eraser"></i> Remove signature and stamp</button>' :
            '<button type="button" class="rc-btn stamp" data-signstamp' + (allIn ? '' : ' disabled') + '><i class="fas fa-stamp"></i> Sign and engrave stamp</button>') +
          '</div>' +
          (p.signed && p.stamped ? '<button type="button" class="rc-btn pri" data-nextp><i class="fas fa-forward"></i> Next card waiting for the Principal</button>' : '');
        ta = box.querySelector('textarea'); err = box.querySelector('.rc-err');
        sig = Pad(box.querySelector('[data-ppad]'), { height: 130, base: true, placeholder: 'Principal’s signature', onChange: function () { changed = true; pv(); } });
        var pi = S.ink.principal || {};
        if (pi.signature) sig.set(pi.signature);
        else if (o.savedSig()) sig.set(o.savedSig());   /* sign once: the saved signature is ready, one tap signs */
        ta.oninput = function () { changed = true; pv(); };
        box.querySelector('[data-clear]').onclick = function () { sig.clear(); };
        var us = box.querySelector('[data-usesig]'); if (us) us.onclick = function () { sig.set(o.savedSig()).then(pv); changed = true; };
        box.querySelector('[data-save]').onclick = function () { save(this, {}); };
        var ss = box.querySelector('[data-signstamp]'); if (ss) ss.onclick = function () {
          if (sig.empty()) { err.textContent = 'Sign in the signature box first.'; return; }
          save(this, { sign: true, stamp: true }, true);
        };
        var un = box.querySelector('[data-unsign]'); if (un) un.onclick = function () { save(this, { sign: false, stamp: false }); };
        var nx = box.querySelector('[data-nextp]'); if (nx) nx.onclick = function () {
          var j = o.list.findIndex(function (c, idx) { return idx !== S.i && c.status === 'principal'; });
          if (j === -1) alertBox('Every card that is ready has been signed and stamped. You can release them now.', 'All signed', 'success'); else go(j);
        };
        changed = false;
      }
      var t = null;
      function pv() { clearTimeout(t); t = setTimeout(function () { S.drafts.principal = { remarks: ta.value.trim(), signature: sig.data() }; renderPaper(); }, 250); }
      function save(btn, extra, engrave) {
        err.textContent = '';
        var old = btn.innerHTML; btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Saving…';
        var payload = Object.assign({ cardId: S.card.id, remarks: ta.value.trim(), signature: sig.data() || null, remember: box.querySelector('[data-remember]').checked }, extra);
        call('savePrincipal', payload).then(function () {
          if (payload.remember && payload.signature && o.setSavedSig) o.setSavedSig(payload.signature);
          return loadInk(S.card.id);
        }).then(function (ink) {
          S.ink = ink; delete S.drafts.principal; changed = false;
          if (engrave) { S.engrave = true; toast('Signed and stamped.'); } else toast('Saved.');
          if (sig) sig.destroy();
          draw(); renderPaper();
        }).catch(function (e) { err.textContent = errText(e); btn.disabled = false; btn.innerHTML = old; });
      }
      box._refresh = function () {
        var p2 = S.card.principal || {};
        var allIn2 = subjectsOf(S.card).every(function (x) { return x.state === 'submitted'; });
        if (!changed && (p2.signed !== p.signed || p2.stamped !== p.stamped || allIn2 !== allIn || (p2.remarks || '') !== (p.remarks || ''))) { if (sig) sig.destroy(); draw(); }
      };
      draw();
    }
    load();
    return sh;
  }

  /* ---------------------------------------------------------- shared list pieces */
  function cyclePicker(cycles, cur) {
    var open = cycles.filter(function (c) { return c.status !== 'closed'; }), past = cycles.filter(function (c) { return c.status === 'closed'; });
    function opt(c) { return '<option value="' + esc(c.id) + '"' + (c.id === cur ? ' selected' : '') + '>' + esc(c.title + (c.status === 'released' ? ' (released)' : '')) + '</option>'; }
    return '<select data-cycle style="font:inherit;font-size:.85rem;font-weight:700;padding:.45rem .7rem;border:1.5px solid rgba(38,51,49,.14);border-radius:10px;background:#fff;color:#245F5A;max-width:100%">' +
      (open.length ? '<optgroup label="Current">' + open.map(opt).join('') + '</optgroup>' : '') + (past.length ? '<optgroup label="Past report periods">' + past.map(opt).join('') + '</optgroup>' : '') + '</select>';
  }
  function filterBar(F, cards, opts) {
    var ks = {}, yrs = {}, subs = {}, tutors = {};
    cards.forEach(function (c) {
      if (c.keyStage) ks[c.keyStage] = 1;
      if (c.year != null) yrs[c.year] = 1;
      subjectsOf(c).forEach(function (s) { if (!opts.mineOnly || s.tutorId === opts.uid) subs[s.key] = s.subjectName; if (s.tutorId) tutors[s.tutorId] = s.tutorName || 'Tutor'; });
    });
    function sel(name, label, map, val, fmt) {
      var keys = Object.keys(map).sort(function (a, b) { return fmt ? (Number(a) - Number(b)) : String(map[a]).localeCompare(String(map[b])); });
      return '<select data-f="' + name + '" aria-label="' + label + '"><option value="">' + label + '</option>' + keys.map(function (k) { return '<option value="' + esc(k) + '"' + (String(val) === String(k) ? ' selected' : '') + '>' + esc(fmt ? fmt(k) : map[k]) + '</option>'; }).join('') + '</select>';
    }
    return '<div class="rc-filters"><input type="search" data-f="q" placeholder="Search a student" value="' + esc(F.q || '') + '">' +
      sel('ks', 'All Key Stages', ks, F.ks, function (k) { return ksShort(k); }) +
      sel('year', 'All Years', yrs, F.year, function (k) { return 'Year ' + k; }) +
      sel('subject', opts.mineOnly ? 'All my subjects' : 'All subjects', subs, F.subject) +
      (opts.tutorFilter ? sel('tutor', 'All tutors', tutors, F.tutor) : '') + '</div>';
  }
  function bindFilters(root, F, render) {
    [].forEach.call(root.querySelectorAll('[data-f]'), function (el) {
      var ev = el.tagName === 'INPUT' ? 'input' : 'change';
      el.addEventListener(ev, function () {
        F[el.dataset.f] = el.value;
        if (el.tagName === 'INPUT') { clearTimeout(F._t); F._t = setTimeout(function () { render(true); }, 180); } else render();
      });
    });
  }
  function passes(c, F, uid) {
    if (F.q && String(c.studentName || '').toLowerCase().indexOf(F.q.toLowerCase().trim()) === -1) return false;
    if (F.ks && c.keyStage !== F.ks) return false;
    if (F.year && String(c.year) !== String(F.year)) return false;
    if (F.subject && !(c.subjects || {})[F.subject]) return false;
    if (F.subject && uid && c.subjects[F.subject].tutorId !== uid) return false;
    if (F.tutor && (c.tutorIds || []).indexOf(F.tutor) === -1) return false;
    return true;
  }
  function savedSignature(uid) {
    return FS().collection('reportSignatures').doc(uid).get().then(function (d) { return d.exists ? d.data().signature || null : null; }).catch(function () { return null; });
  }

  /* ---------------------------------------------------------- tutor */
  function mountTutor(host, opts) {
    style();
    opts = opts || {};
    var S = { cycles: [], cycleId: null, cards: [], loading: true, unsubC: null, unsubK: null, sig: null, lane: 'todo', view: 'students', sigPad: null };
    var F = {};
    host.innerHTML = '<div class="rc"><div class="rc-empty"><i class="fas fa-spinner fa-spin"></i>Loading report cards…</div></div>';
    var root = host.firstChild;
    savedSignature(opts.uid).then(function (s) { S.sig = s; });

    S.unsubC = FS().collection('reportCycles').orderBy('generatedAt', 'desc').limit(30).onSnapshot(function (snap) {
      S.cycles = snap.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); });
      if (!S.cycleId || !S.cycles.some(function (c) { return c.id === S.cycleId; })) {
        var cur = S.cycles.filter(function (c) { return c.status === 'open'; })[0] || S.cycles.filter(function (c) { return c.status !== 'closed'; })[0] || S.cycles[0];
        pick(cur ? cur.id : null);
      } else render();
    }, function (e) { root.innerHTML = '<div class="rc-empty"><i class="fas fa-lock"></i>Report cards could not load: ' + esc(errText(e)) + '</div>'; });

    function pick(id) {
      S.cycleId = id; S.cards = []; S.loading = !!id;
      if (S.unsubK) { S.unsubK(); S.unsubK = null; }
      if (!id) { S.loading = false; render(); return; }
      render();
      S.unsubK = FS().collection('reportCards').where('tutorIds', 'array-contains', opts.uid).where('cycleId', '==', id).onSnapshot(function (snap) {
        S.cards = snap.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); }).sort(function (a, b) { return String(a.studentName).localeCompare(String(b.studentName)); });
        S.loading = false; render();
      }, function (e) { S.loading = false; root.innerHTML = '<div class="rc-empty"><i class="fas fa-triangle-exclamation"></i>' + esc(errText(e)) + '</div>'; });
    }
    function mine(c) { return subjectsOf(c).filter(function (s) { return s.tutorId === opts.uid; }); }
    function todo(c) { return !c.released && mine(c).some(function (s) { return s.state !== 'submitted'; }); }
    function render(keepFocus) {
      var cyc = S.cycles.filter(function (c) { return c.id === S.cycleId; })[0];
      if (!S.cycles.length || !cyc) {
        root.innerHTML = '<div class="rc-bar"><div><h3><i class="fas fa-award" style="color:#C9A23F"></i> Report cards</h3><div class="sub">When the Studio Desk generates report cards for an exam series, your students appear here for your grade check, comment and signature.</div></div></div><div class="rc-empty"><i class="fas fa-award"></i>No report cards yet.</div>';
        return;
      }
      var closed = cyc.status === 'closed';
      var all = S.cards;
      var mineSubs = 0, doneSubs = 0, needGrade = 0;
      all.forEach(function (c) { mine(c).forEach(function (s) { mineSubs++; if (s.state === 'submitted') doneSubs++; else if (s.markState === 'ungraded' && !s.absent) needGrade++; }); });
      var list = all.filter(function (c) { return passes(c, F, opts.uid); });
      var todoL = list.filter(todo), doneL = list.filter(function (c) { return !todo(c); });
      var pct = mineSubs ? Math.round(doneSubs / mineSubs * 100) : 0;
      var dl = cyc.tutorDeadline ? '<span class="rc-chip ' + (cyc.tutorDeadline < todayStr() && doneSubs < mineSubs ? 'red' : 'gold') + '"><i class="fas fa-clock"></i> Submit by ' + esc(dayStr(cyc.tutorDeadline)) + '</span>' : '';
      var h = '<div class="rc-bar"><div><h3><i class="fas fa-award" style="color:#C9A23F"></i> Report cards</h3><div class="sub">Check each grade, write your comment, sign and submit for review. Marks come straight from the exams you graded.</div></div>' +
        '<div style="display:flex;gap:.5rem;align-items:center;flex-wrap:wrap">' + cyclePicker(S.cycles, S.cycleId) + '</div></div>' +
        '<div style="display:flex;gap:.4rem;flex-wrap:wrap;align-items:center"><span class="rc-chip"><i class="fas fa-calendar-day"></i> ' + esc([cyc.term, cyc.academicYear].filter(Boolean).join(' · ') || 'Report period') + '</span>' +
        (cyc.examType && cyc.examType !== 'all' ? '<span class="rc-chip grey">' + esc(cyc.examType) + ' exams</span>' : '') + dl +
        (closed ? '<span class="rc-chip grey"><i class="fas fa-lock"></i> Closed</span>' : (cyc.status === 'released' ? '<span class="rc-chip blue"><i class="fas fa-paper-plane"></i> Released</span>' : '')) + '</div>';
      h += '<div class="rc-seg" data-tv><button type="button" data-v="students" class="' + (S.view === 'students' ? 'on' : '') + '"><i class="fas fa-user-graduate"></i> My students</button><button type="button" data-v="sig" class="' + (S.view === 'sig' ? 'on' : '') + '"><i class="fas fa-signature"></i> My signature' + (S.sig ? ' <i class="fas fa-circle-check" style="color:#2EB872"></i>' : '') + '</button></div>';
      if (S.view === 'sig' && S.sigPad && !S.sigPad.empty() && document.body.contains(root) && root.querySelector('[data-mysig]')) return;   /* never wipe a signature being drawn */
      if (S.sigPad) { S.sigPad.destroy(); S.sigPad = null; }
      if (S.view === 'sig') { root.innerHTML = h + sigPanelHtml(closed); bindTop(); bindTv(); bindSig(closed); return; }
      if (S.loading) { root.innerHTML = h + '<div class="rc-empty"><i class="fas fa-spinner fa-spin"></i>Loading your students…</div>'; bindTop(); bindTv(); return; }
      h += '<div class="rc-tiles">' +
        tile('fa-user-graduate', 'My students', all.length, 'on this report') +
        tile('fa-hourglass-half', 'To do', all.filter(todo).length, 'students waiting for you') +
        tile('fa-triangle-exclamation', 'Need a grade', needGrade, needGrade ? 'grade them in the Exams panel' : 'every paper is graded') +
        '<div class="rc-tile"><div class="l"><i class="fas fa-circle-check"></i> Done</div><div class="v">' + pct + '%</div><div class="rc-prog" style="margin-top:.35rem"><span style="width:' + pct + '%"></span></div><div class="s" style="margin-top:.25rem">' + doneSubs + ' of ' + mineSubs + ' subjects submitted</div></div></div>';
      if (!all.length) { root.innerHTML = h + '<div class="rc-empty"><i class="fas fa-user-graduate"></i>None of your students are on this report.</div>'; bindTop(); return; }
      h += filterBar(F, all, { mineOnly: true, uid: opts.uid });
      h += '<div class="rc-list">' + (todoL.length ? todoL.map(row).join('') : '<div class="rc-empty"><i class="fas fa-champagne-glasses"></i>' + (all.filter(todo).length ? 'Nobody matches these filters.' : 'All done! Every report card of yours is submitted for review.') + '</div>') + '</div>';
      h += '<details class="rc-pad-done"' + (S.doneOpen ? ' open' : '') + '><summary><i class="fas fa-folder-closed" style="color:#2EB872"></i> Done report cards <span class="rc-chip ok">' + doneL.length + '</span></summary><div class="rc-list">' + (doneL.length ? doneL.map(row).join('') : '<div class="rc-empty" style="border:0">Submitted report cards move here.</div>') + '</div></details>';
      var focusEl = keepFocus && document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.f : null;
      root.innerHTML = h;
      bindTop();
      bindFilters(root, F, render);
      if (focusEl) { var el = root.querySelector('[data-f="' + focusEl + '"]'); if (el) { el.focus(); if (el.setSelectionRange) el.setSelectionRange(el.value.length, el.value.length); } }
      root.querySelector('.rc-pad-done').ontoggle = function () { S.doneOpen = this.open; };
      [].forEach.call(root.querySelectorAll('[data-card]'), function (r) {
        r.onclick = function () {
          if (closed) { alertBox('This report period is closed.', 'Report cards'); return; }
          var ordered = todoL.concat(doneL);
          var idx = ordered.findIndex(function (c) { return c.id === r.dataset.card; });
          openCard({ list: ordered, index: idx, who: { uid: opts.uid, name: opts.name, role: 'tutor' }, cycle: cyc, autoNext: true, isTodo: todo,
            mineOf: function (c) { return mine(c).map(function (s) { return s.key; }); },
            savedSig: function () { return S.sig; }, setSavedSig: function (x) { S.sig = x; },
            onOpenExams: opts.onOpenExams || null });
        };
      });
    }
    function row(c) {
      var my = mine(c);
      var chips = my.map(function (s) {
        if (s.state === 'submitted') return '<span class="rc-chip ok"><i class="fas fa-circle-check"></i> ' + esc(s.subjectName) + (s.grade ? ' · ' + esc(s.grade) : '') + '</span>';
        if (s.markState === 'ungraded' && !s.absent) return '<span class="rc-chip warn"><i class="fas fa-triangle-exclamation"></i> ' + esc(s.subjectName) + ' · not graded</span>';
        if (s.markState === 'none') return '<span class="rc-chip grey">' + esc(s.subjectName) + ' · no exam</span>';
        return '<span class="rc-chip">' + esc(s.subjectName) + (s.pct != null ? ' · ' + num(s.pct) + '% ' + esc(s.grade) : '') + (s.state === 'draft' ? ' · draft' : '') + '</span>';
      }).join('');
      var done = !todo(c);
      return '<div class="rc-row" data-card="' + esc(c.id) + '" role="button" tabindex="0"><div class="rc-av">' + esc(initials(c.studentName)) + '</div>' +
        '<div style="min-width:0"><div class="nm">' + esc(c.studentName) + '</div><div class="mt">' + esc([ksShort(c.keyStage), c.year != null ? 'Year ' + c.year : ''].filter(Boolean).join(' · ')) + '</div><div class="rc-chips">' + chips + '</div></div>' +
        '<div class="end">' + (done ? '<span class="rc-chip ok"><i class="fas fa-check"></i> Submitted</span><i class="fas fa-chevron-right chev"></i>' : '<span class="rc-go"><i class="fas fa-pen-to-square"></i> Open card</span>') + '</div></div>';
    }
    function bindTop() { var s = root.querySelector('[data-cycle]'); if (s) s.onchange = function () { pick(s.value); }; bindTv(); }
    function bindTv() { [].forEach.call(root.querySelectorAll('[data-v]'), function (b) { b.onclick = function () { if (S.view === b.dataset.v) return; S.view = b.dataset.v; render(); }; }); }
    /* My signature: sign once here; it goes on every subject you teach on every open report card. */
    function sigPanelHtml(closed) {
      var open = 0; S.cards.forEach(function (c) { if (!c.released) mine(c).forEach(function (s) { if (s.state !== 'submitted') open++; }); });
      return '<div class="rc-panel rc-sigset"><h4><i class="fas fa-signature" style="color:#C9A23F"></i> My signature</h4>' +
        '<div class="rc-note"><i class="fas fa-circle-info"></i><div>Sign once here and press <b>Save my signature</b>. It goes on <b>every subject you teach</b> on every report card that is still open' + (open ? ' (<b>' + open + '</b> subject' + (open === 1 ? '' : 's') + ' in this period)' : '') + ', and on new ones as you open them. Your comments and grades are not touched, and subjects you already submitted keep their signature.</div></div>' +
        (S.sig ? '<div class="cur"><small>YOUR SAVED SIGNATURE</small><img src="' + S.sig + '" alt="Your saved signature"></div>' : '') +
        '<b style="font-size:.84rem;color:#245F5A">' + (S.sig ? 'Sign again to change it' : 'Sign here') + '</b><div data-mysig></div>' +
        '<div class="rc-pad-tools"><span class="grow" style="font-size:.74rem;color:#5A6E6A">Use your finger, a stylus or the mouse.</span><button type="button" class="rc-btn sm ghost" data-myclear><i class="fas fa-eraser"></i> Clear</button></div>' +
        '<div class="rc-err" style="color:#C0392B;font-size:.8rem;font-weight:700;min-height:1em"></div>' +
        '<div class="rc-acts">' + (S.sig ? '<button type="button" class="rc-btn" data-reapply><i class="fas fa-rotate"></i> Put my saved signature on all my subjects</button>' : '') + '<button type="button" class="rc-btn pri" data-mysave><i class="fas fa-floppy-disk"></i> Save my signature</button></div></div>';
    }
    function bindSig(closed) {
      var box = root.querySelector('[data-mysig]'); if (!box) return;
      S.sigPad = Pad(box, { height: 170, base: true, placeholder: 'Sign here with your finger, pen or mouse' });
      var err = root.querySelector('.rc-sigset .rc-err');
      root.querySelector('[data-myclear]').onclick = function () { S.sigPad.clear(); };
      function send(btn, signature) {
        err.textContent = '';
        var old = btn.innerHTML; btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Signing your subjects…';
        call('setSignature', { signature: signature }).then(function (r) {
          S.sig = signature;
          if (S.sigPad) { S.sigPad.destroy(); S.sigPad = null; }
          toast(r.subjects ? 'Signature saved and added to ' + r.subjects + ' subject' + (r.subjects === 1 ? '' : 's') + ' on ' + r.cards + ' report card' + (r.cards === 1 ? '' : 's') + '.' : 'Signature saved. It goes on your subjects as report cards open.');
          if (r.failed) alertBox(r.failed + ' report card' + (r.failed === 1 ? '' : 's') + ' could not be signed just now. Press the button again in a moment.', 'Almost done', 'info');
          render();
        }).catch(function (e) { err.textContent = errText(e); btn.disabled = false; btn.innerHTML = old; });
      }
      root.querySelector('[data-mysave]').onclick = function () { var d = S.sigPad.data(); if (!d) { err.textContent = 'Sign in the box first.'; return; } send(this, d); };
      var ra = root.querySelector('[data-reapply]'); if (ra) ra.onclick = function () { send(this, S.sig); };
    }
    return { destroy: function () { if (S.unsubC) S.unsubC(); if (S.unsubK) S.unsubK(); } };
  }
  function tile(ic, l, v, s) { return '<div class="rc-tile"><div class="l"><i class="fas ' + ic + '"></i> ' + esc(l) + '</div><div class="v">' + esc(v) + '</div><div class="s">' + esc(s || '') + '</div></div>'; }

  /* ---------------------------------------------------------- admin */
  var STATUS = {
    tutors: { label: 'Waiting for tutors', chip: 'warn', icon: 'hourglass-half' },
    principal: { label: 'Ready for the Principal', chip: 'gold', icon: 'user-tie' },
    ready: { label: 'Signed and stamped', chip: 'blue', icon: 'stamp' },
    released: { label: 'Released', chip: 'ok', icon: 'paper-plane' }
  };
  function mountAdmin(host, opts) {
    style();
    opts = opts || {};
    var S = { cycles: [], cycleId: null, cards: [], unsubC: null, unsubK: null, sig: null, lane: 'all', tab: 'students' };
    var F = {};
    host.innerHTML = '<div class="rc"><div class="rc-empty"><i class="fas fa-spinner fa-spin"></i>Loading report cards…</div></div>';
    var root = host.firstChild;
    savedSignature(opts.uid).then(function (s) { S.sig = s; if (S.cycleId) render(); });
    S.unsubC = FS().collection('reportCycles').orderBy('generatedAt', 'desc').limit(60).onSnapshot(function (snap) {
      S.cycles = snap.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); });
      render();
    }, function (e) { root.innerHTML = '<div class="rc-empty"><i class="fas fa-lock"></i>' + esc(errText(e)) + '</div>'; });

    function open(id) {
      S.cycleId = id; S.cards = []; S.loading = true; S.lane = 'all'; S.tab = 'students';
      if (S.unsubK) { S.unsubK(); S.unsubK = null; }
      if (!id) { render(); return; }
      render();
      S.unsubK = FS().collection('reportCards').where('cycleId', '==', id).onSnapshot(function (snap) {
        S.cards = snap.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); }).sort(function (a, b) { return String(a.studentName).localeCompare(String(b.studentName)); });
        S.loading = false; render();
      }, function (e) { S.loading = false; alertBox(errText(e), 'Report cards', 'error'); });
    }
    function render(keepFocus) { if (!S.cycleId) listView(); else cycleView(keepFocus); }

    function listView() {
      var cur = S.cycles.filter(function (c) { return c.status !== 'closed'; }), past = S.cycles.filter(function (c) { return c.status === 'closed'; });
      var h = '<div class="rc-bar"><div><h3><i class="fas fa-award" style="color:#C9A23F"></i> Report cards</h3><div class="sub">Generate the report cards for an exam series. Tutors check grades, comment and sign; the Principal adds remarks, signs and stamps; then release them all at once to students and parents.</div></div>' +
        '<button type="button" class="rc-btn pri" data-gen><i class="fas fa-wand-magic-sparkles"></i> Generate report cards</button></div>';
      h += cur.length ? '<div class="rc-list">' + cur.map(cycleCard).join('') + '</div>' : '<div class="rc-empty"><i class="fas fa-award"></i>No report period is open. Press <b>Generate report cards</b> when an exam series has been marked.</div>';
      if (past.length) h += '<details class="rc-pad-done"><summary><i class="fas fa-box-archive" style="color:#5A6E6A"></i> Past report periods <span class="rc-chip grey">' + past.length + '</span></summary><div class="rc-list">' + past.map(cycleCard).join('') + '</div></details>';
      root.innerHTML = h;
      root.querySelector('[data-gen]').onclick = generateDialog;
      [].forEach.call(root.querySelectorAll('[data-pa]'), function (b) {
        b.onclick = function (e) {
          e.stopPropagation();
          var c = S.cycles.filter(function (x) { return x.id === b.dataset.id; })[0]; if (!c) return;
          var menu = b.closest('details'); if (menu) menu.removeAttribute('open');
          var a = b.dataset.pa;
          if (a === 'open') open(c.id);
          else if (a === 'edit') editDialog(c);
          else if (a === 'sync') busy(b, 'Updating…', call('sync', { cycleId: c.id }).then(function (r) { toast('Updated: ' + r.students + ' students, ' + r.marked + ' subjects with marks.'); }));
          else if (a === 'reopen') busy(b, 'Opening…', call('close', { cycleId: c.id, reopen: true }).then(function () { toast('Report period reopened.'); }));
          else if (a === 'close') closePeriod(c, null);
        };
      });
      [].forEach.call(root.querySelectorAll('.rc-pc'), function (el) {
        el.onclick = function (e) { if (e.target.closest('button,summary,details')) return; open(el.dataset.cyc); };
      });
    }
    function cycleCard(c) {
      var k = c.counts || {};
      var subPct = k.subjects ? Math.round((k.submitted || 0) / k.subjects * 100) : 0;
      var st = c.status === 'closed' ? ['grey', 'lock', 'Closed'] : (c.status === 'released' ? ['blue', 'paper-plane', 'Released'] : ['ok', 'circle-dot', 'In progress']);
      var ex = c.examType && c.examType !== 'all' ? c.examType + ' exams' : 'All exams';
      var more = (c.status !== 'closed' ? '<button type="button" data-pa="sync" data-id="' + esc(c.id) + '"><i class="fas fa-rotate"></i> Update students and marks</button><hr><button type="button" class="danger" data-pa="close" data-id="' + esc(c.id) + '"><i class="fas fa-box-archive"></i> Close this period</button>' :
        '<button type="button" data-pa="reopen" data-id="' + esc(c.id) + '"><i class="fas fa-lock-open"></i> Reopen</button>');
      return '<article class="rc-pc ' + esc(c.status || '') + '" data-cyc="' + esc(c.id) + '" tabindex="0">' +
        '<div class="top"><div class="ic"><i class="fas fa-award"></i></div><div class="ti"><b>' + esc(c.title) + '</b><small>' + esc([c.term, c.academicYear, ex].filter(Boolean).join(' · ')) + '</small></div>' +
        '<span class="rc-chip ' + st[0] + '"><i class="fas fa-' + st[1] + '"></i> ' + st[2] + '</span></div>' +
        '<div class="meta">' + (c.from && c.to ? '<span><i class="fas fa-calendar-day"></i> Exams <b>' + esc(dayStr(c.from)) + ' – ' + esc(dayStr(c.to)) + '</b></span>' : '') +
        (c.tutorDeadline ? '<span><i class="fas fa-clock"></i> Tutors by <b>' + esc(dayStr(c.tutorDeadline)) + '</b></span>' : '') +
        '<span><i class="fas fa-user-graduate"></i> <b>' + (k.students || 0) + '</b> students</span></div>' +
        '<div class="pg"><div class="rc-prog"><span style="width:' + subPct + '%"></span></div><small><b>' + (k.submitted || 0) + '</b> of ' + (k.subjects || 0) + ' subjects in · ' + subPct + '%</small></div>' +
        ((k.waitingPrincipal || k.ready || k.released) ? '<div class="rc-chips" style="margin:0">' + (k.waitingPrincipal ? '<span class="rc-chip gold"><i class="fas fa-user-tie"></i> ' + k.waitingPrincipal + ' for the Principal</span>' : '') + (k.ready ? '<span class="rc-chip blue"><i class="fas fa-stamp"></i> ' + k.ready + ' ready to release</span>' : '') + (k.released ? '<span class="rc-chip ok"><i class="fas fa-paper-plane"></i> ' + k.released + ' released</span>' : '') + '</div>' : '') +
        '<div class="acts"><div class="main"><button type="button" class="rc-btn pri" data-pa="open" data-id="' + esc(c.id) + '"><i class="fas fa-folder-open"></i> Open report cards</button><button type="button" class="rc-btn" data-pa="edit" data-id="' + esc(c.id) + '"><i class="fas fa-pen"></i> Edit details</button></div>' +
        '<details class="rc-more"><summary class="rc-btn" aria-label="More actions"><i class="fas fa-ellipsis"></i> More</summary><div class="rc-menu" role="menu">' + more + '</div></details></div></article>';
    }

    function cycleView(keepFocus) {
      var c = S.cycles.filter(function (x) { return x.id === S.cycleId; })[0];
      if (!c) { S.cycleId = null; return listView(); }
      var closed = c.status === 'closed';
      var cards = S.cards;
      var by = { tutors: [], principal: [], ready: [], released: [] };
      cards.forEach(function (x) { (by[x.status] || by.tutors).push(x); });
      var subjTotal = 0, subjIn = 0;
      cards.forEach(function (x) { var k = x.counts || {}; subjTotal += k.subjects || 0; subjIn += k.submitted || 0; });
      var pct = subjTotal ? Math.round(subjIn / subjTotal * 100) : 0;
      var h = '<div class="rc-bar"><div><button type="button" class="rc-btn sm ghost" data-back><i class="fas fa-arrow-left"></i> All report periods</button>' +
        '<h3 style="margin-top:.35rem"><i class="fas fa-award" style="color:#C9A23F"></i> ' + esc(c.title) + '</h3><div class="sub">' + esc([c.term, c.academicYear, c.examType && c.examType !== 'all' ? c.examType + ' exams' : 'All exams', c.from && c.to ? dayStr(c.from) + ' to ' + dayStr(c.to) : '', c.tutorDeadline ? 'tutors by ' + dayStr(c.tutorDeadline) : ''].filter(Boolean).join(' · ')) + '</div></div>' +
        '<div style="display:flex;gap:.4rem;flex-wrap:wrap">' +
        (closed ? '<button type="button" class="rc-btn" data-reopen><i class="fas fa-lock-open"></i> Reopen</button>' :
          '<button type="button" class="rc-btn" data-sync title="Adds students who joined since and brings marks up to date. Nothing submitted is changed."><i class="fas fa-rotate"></i> Update students and marks</button>' +
          '<button type="button" class="rc-btn stamp" data-signall' + (by.principal.length ? '' : ' disabled') + '><i class="fas fa-stamp"></i> Sign and stamp all ready (' + by.principal.length + ')</button>' +
          '<button type="button" class="rc-btn pri" data-release' + (by.ready.length ? '' : ' disabled') + '><i class="fas fa-paper-plane"></i> Release report cards (' + by.ready.length + ')</button>') +
        '<button type="button" class="rc-btn" data-edit><i class="fas fa-pen"></i> Edit details</button><button type="button" class="rc-btn" data-more><i class="fas fa-ellipsis"></i> More</button></div></div>';
      if (S.loading) { root.innerHTML = h + '<div class="rc-empty"><i class="fas fa-spinner fa-spin"></i>Loading report cards…</div>'; bindHead(c); return; }
      h += '<div class="rc-tiles">' +
        tile('fa-user-graduate', 'Students', cards.length, 'report cards') +
        '<div class="rc-tile"><div class="l"><i class="fas fa-chalkboard-user"></i> Tutors</div><div class="v">' + pct + '%</div><div class="rc-prog" style="margin-top:.35rem"><span style="width:' + pct + '%"></span></div><div class="s" style="margin-top:.25rem">' + subjIn + ' of ' + subjTotal + ' subjects submitted</div></div>' +
        tile('fa-hourglass-half', 'Waiting for tutors', by.tutors.length, '') +
        tile('fa-user-tie', 'For the Principal', by.principal.length, 'all subjects in') +
        tile('fa-stamp', 'Signed and stamped', by.ready.length, 'ready to release') +
        tile('fa-paper-plane', 'Released', by.released.length, 'sent to families') + '</div>';
      var gone = Object.keys(c.excluded || {});
      if (gone.length) h += '<div class="rc-note"><i class="fas fa-user-slash"></i><div><b>' + gone.length + ' student' + (gone.length === 1 ? '' : 's') + '</b> removed from this period (did not do the exams). <button type="button" class="rc-btn sm ghost" data-gone>See and restore</button></div></div>';
      if (!S.sig && !closed) h += '<div class="rc-note"><i class="fas fa-signature"></i><div>Tip: sign the first card with <b>Remember my signature</b> ticked. After that you can sign each card with one tap, or <b>Sign and stamp all ready</b> at once.</div></div>';
      h += '<div class="rc-seg" data-tabsx><button type="button" data-t="students" class="' + (S.tab === 'students' ? 'on' : '') + '"><i class="fas fa-user-graduate"></i> Students</button><button type="button" data-t="tutors" class="' + (S.tab === 'tutors' ? 'on' : '') + '"><i class="fas fa-chalkboard-user"></i> Tutors</button><button type="button" data-t="performance" class="' + (S.tab === 'performance' ? 'on' : '') + '"><i class="fas fa-ranking-star"></i> Overall performance</button></div>';
      if (S.tab === 'tutors') h += tutorsTable(cards);
      else if (S.tab === 'performance') h += performanceHtml(c, cards);
      else {
        var list = cards.filter(function (x) { return passes(x, F); });
        var lanes = [['all', 'All', list.length]].concat(['tutors', 'principal', 'ready', 'released'].map(function (k) { return [k, STATUS[k].label, list.filter(function (x) { return x.status === k; }).length]; }));
        h += filterBar(F, cards, { tutorFilter: true });
        h += '<div class="rc-seg" data-lanes>' + lanes.map(function (l) { return '<button type="button" data-l="' + l[0] + '" class="' + (S.lane === l[0] ? 'on' : '') + '">' + esc(l[1]) + ' <span class="n">' + l[2] + '</span></button>'; }).join('') + '</div>';
        var shown = list.filter(function (x) { return S.lane === 'all' || x.status === S.lane; });
        S.closed = closed;
        h += '<div class="rc-list">' + (shown.length ? shown.map(adminRow).join('') : '<div class="rc-empty"><i class="fas fa-filter"></i>No report cards here.</div>') + '</div>';
        S.shown = shown;
      }
      var focusEl = keepFocus && document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.f : null;
      root.innerHTML = h;
      bindHead(c);
      bindFilters(root, F, render);
      if (focusEl) { var el = root.querySelector('[data-f="' + focusEl + '"]'); if (el) { el.focus(); if (el.setSelectionRange) el.setSelectionRange(el.value.length, el.value.length); } }
      [].forEach.call(root.querySelectorAll('[data-t]'), function (b) { b.onclick = function () { S.tab = b.dataset.t; render(); }; });
      [].forEach.call(root.querySelectorAll('[data-l]'), function (b) { b.onclick = function () { S.lane = b.dataset.l; render(); }; });
      [].forEach.call(root.querySelectorAll('[data-tutor]'), function (r) { r.onclick = function () { F.tutor = r.dataset.tutor; S.tab = 'students'; S.lane = 'all'; render(); }; });
      var gb = root.querySelector('[data-gone]'); if (gb) gb.onclick = function () { removedDialog(c); };
      if (S.tab === 'performance') bindPerformance(c, cards);
      [].forEach.call(root.querySelectorAll('[data-exclude]'), function (b) {
        b.onclick = function (e) { e.stopPropagation(); var x = cards.filter(function (y) { return y.id === b.dataset.exclude; })[0]; if (x) excludeStudent(c, x, b); };
      });
      [].forEach.call(root.querySelectorAll('[data-card]'), function (r) {
        r.onclick = function () {
          var list2 = S.shown || cards;
          var idx = list2.findIndex(function (x) { return x.id === r.dataset.card; });
          openCard({ list: list2.slice(), index: idx, who: { uid: opts.uid, name: opts.name || 'Studio Desk', role: 'admin' }, cycle: c,
            mineOf: function (card) { return subjectsOf(card).map(function (s) { return s.key; }); }, highlightOf: function () { return []; },
            standingOf: function (card) { return standingsOf(S.cards, c.standingsHidden === true)[card.id] || null; },
            savedSig: function () { return S.sig; }, setSavedSig: function (x) { S.sig = x; },
            onOpenExams: opts.onOpenExams || null });
        };
      });
    }
    function adminRow(x) {
      var st = STATUS[x.status] || STATUS.tutors;
      var dots = subjectsOf(x).map(function (s) {
        var cls = s.state === 'submitted' ? 'submitted' : (s.markState === 'ungraded' && !s.absent ? 'ungraded' : (s.state === 'draft' ? 'draft' : ''));
        var t = s.subjectName + ': ' + (s.state === 'submitted' ? 'submitted by ' + (s.submittedByName || s.tutorName) : (s.markState === 'ungraded' && !s.absent ? 'exam not graded' : (s.state === 'draft' ? 'draft' : 'waiting')) + (s.tutorName ? ' (' + s.tutorName + ')' : ' (no tutor)'));
        return '<span class="rc-dot ' + cls + '" title="' + esc(t) + '"></span>';
      }).join('');
      var k = x.counts || {};
      return '<div class="rc-row" data-card="' + esc(x.id) + '" role="button" tabindex="0"><div class="rc-av">' + esc(initials(x.studentName)) + '</div>' +
        '<div style="min-width:0"><div class="nm">' + esc(x.studentName) + '</div><div class="mt">' + esc([ksShort(x.keyStage), x.year != null ? 'Year ' + x.year : '', (k.submitted || 0) + ' of ' + (k.subjects || 0) + ' subjects in', x.overall && x.overall.pct != null ? 'overall ' + Math.round(x.overall.pct) + '% ' + x.overall.grade : ''].filter(Boolean).join(' · ')) + '</div><div class="rc-dots">' + dots + '</div></div>' +
        '<div class="end">' + (!x.released && !S.closed ? '<button type="button" class="rc-btn sm ghost" data-exclude="' + esc(x.id) + '" title="Remove this student from the period: no report card"><i class="fas fa-user-slash"></i> Did not do exams</button>' : '') + '<span class="rc-chip ' + st.chip + '"><i class="fas fa-' + st.icon + '"></i> ' + esc(st.label) + '</span><i class="fas fa-chevron-right chev"></i></div></div>';
    }
    /* ---------- Performance: every student ranked, overall and per subject, by Year group or Key Stage */
    function pfGroups(cards) {
      var g = {};
      cards.forEach(function (x) {
        var ks = String(x.keyStage || '');
        if (x.year != null) { var yk = 'y:' + ks + '|' + x.year; g[yk] = g[yk] || { id: yk, label: 'Year ' + x.year, sub: ksShort(ks), ks: ks, n: 0, kind: 'year', order: (ksNum(ks) || 0) * 100 + Number(x.year) }; g[yk].n++; }
        var kk = 'k:' + ks; g[kk] = g[kk] || { id: kk, label: 'All ' + (ksShort(ks) || 'students'), sub: 'whole Key Stage', ks: ks, n: 0, kind: 'ks', order: (ksNum(ks) || 0) * 100 + 99 }; g[kk].n++;
      });
      return Object.keys(g).map(function (k) { return g[k]; }).sort(function (a, b) { return a.order - b.order; });
    }
    function heatOf(p) {
      if (p == null) return ['#fff', '#5A6E6A'];
      var steps = [[90, '#245F5A', '#fff'], [80, '#3E9E92', '#fff'], [70, '#6FC2B6', '#0f2f2c'], [60, '#97D3CA', '#0f2f2c'], [50, '#BFE3DD', '#1d3b38'], [40, '#DDEFEB', '#263331'], [0, '#F4F7F6', '#263331']];
      for (var i = 0; i < steps.length; i++) if (p >= steps[i][0]) return [steps[i][1], steps[i][2]];
      return ['#F4F7F6', '#263331'];
    }
    function pfModel(c, cards) {
      var groups = pfGroups(cards);
      if (!S.pfGroup || !groups.some(function (g) { return g.id === S.pfGroup; })) S.pfGroup = groups.length ? groups[0].id : '';
      var grp = groups.filter(function (g) { return g.id === S.pfGroup; })[0];
      var stAll = standingsOf(cards, false);
      var inG = !grp ? [] : cards.filter(function (x) { return grp.kind === 'ks' ? String(x.keyStage || '') === grp.ks : 'y:' + String(x.keyStage || '') + '|' + x.year === grp.id; });
      var pick = function (st) { return grp && grp.kind === 'ks' ? st.keyStage : st.year; };
      var pickS = function (z) { return z ? (grp && grp.kind === 'ks' ? z.keyStage : z.year) : null; };
      var rows = inG.map(function (x) { var st = stAll[x.id]; return { card: x, st: st, ov: overallPct(x), pos: pick(st) }; })
        .sort(function (a, b) { return (a.pos ? a.pos.position : 1e9) - (b.pos ? b.pos.position : 1e9) || String(a.card.studentName).localeCompare(String(b.card.studentName)); });
      var subs = {};
      inG.forEach(function (x) { subjectsOf(x).forEach(function (s) { subs[s.key] = subs[s.key] || s.subjectName; }); });
      var subKeys = Object.keys(subs).sort(function (a, b) { return String(subs[a]).localeCompare(String(subs[b])); });
      return { groups: groups, grp: grp, rows: rows, subs: subs, subKeys: subKeys, pickS: pickS };
    }
    function performanceHtml(c, cards) {
      if (!cards.length) return '<div class="rc-empty"><i class="fas fa-ranking-star"></i>No report cards yet.</div>';
      var M = pfModel(c, cards), hidden = c.standingsHidden === true;
      var ranked = M.rows.filter(function (r) { return r.ov != null; });
      var avg = ranked.length ? r1(ranked.reduce(function (a, r) { return a + r.ov; }, 0) / ranked.length) : null;
      var best = ranked[0];
      var h = '<div class="rc-pf">';
      h += '<div class="rc-note' + (hidden ? ' warn' : ' ok') + '"><i class="fas fa-' + (hidden ? 'eye-slash' : 'users-viewfinder') + '"></i><div style="flex:1">' +
        (hidden ? '<b>Positions are hidden from families</b> for this period. Report cards, PDFs and emails show marks only.' : '<b>Families see where their child stands</b>: their position overall and in each subject, in the Year group and the Key Stage, with the group’s average, highest and lowest marks. No other student is ever named to them.') +
        '<div style="display:flex;gap:.6rem;align-items:center;flex-wrap:wrap;margin-top:.55rem"><label class="rc-switch"><input type="checkbox" data-pf-show' + (hidden ? '' : ' checked') + '> Show positions to families</label>' +
        '<button type="button" class="rc-btn sm" data-pf-refresh title="Work the positions out again from the latest marks and put them on every card in this period, released ones too"><i class="fas fa-rotate"></i> Update positions on the cards</button>' +
        '<button type="button" class="rc-btn sm" data-pf-csv><i class="fas fa-file-csv"></i> Download CSV</button>' +
        (c.standingsAt ? '<span style="font-size:.72rem;color:#5A6E6A">Last put on the cards ' + esc(fmtDate(toDate(c.standingsAt))) + '</span>' : '') + '</div></div></div>';
      var relAll = cards.filter(function (x) { return x.released; }).length, relG = M.rows.filter(function (r) { return r.card.released; }).length, notRelG = M.rows.length - relG;
      var fu = c.familyUpdate || null;
      h += '<div class="rc-pf-box rc-pf-send"><h4><i class="fas fa-paper-plane" style="color:#245F5A"></i> Send the updated report cards to families</h4>' +
        '<p>Each student and their linked parents get a bell on their dashboard and an email with the updated PDF' + (hidden ? ' (positions are hidden for this period, so it shows marks only)' : ', which now shows their position overall and in each subject') + '. They can open and download it any time in Exams &gt; Report cards.' +
        (notRelG ? ' <b>' + notRelG + ' card' + (notRelG === 1 ? '' : 's') + ' in ' + esc(M.grp ? M.grp.label : 'this group') + ' ' + (notRelG === 1 ? 'is' : 'are') + ' not released yet</b>: they go out with positions when you release them.' : '') + '</p>' +
        '<div class="acts"><button type="button" class="rc-btn pri" data-pf-send="group"' + (relG ? '' : ' disabled') + '><i class="fas fa-paper-plane"></i> Send to ' + esc(M.grp ? M.grp.label : 'this group') + ' (' + relG + ')</button>' +
        '<button type="button" class="rc-btn" data-pf-send="all"' + (relAll ? '' : ' disabled') + '><i class="fas fa-users"></i> Send to everyone released (' + relAll + ')</button>' +
        '<button type="button" class="rc-btn" data-pf-dlall' + (M.rows.length ? '' : ' disabled') + '><i class="fas fa-file-arrow-down"></i> Download all in ' + esc(M.grp ? M.grp.label : 'this group') + ' (' + M.rows.length + ')</button></div>' +
        (fu ? '<div class="last"><i class="fas fa-circle-check" style="color:#245F5A"></i> Updated cards last sent ' + esc(fmtDate(toDate(fu.at))) + (fu.cards ? ' (' + fu.cards + ' card' + (fu.cards === 1 ? '' : 's') + ')' : '') + '<button type="button" class="rc-btn sm ghost" data-pf-status><i class="fas fa-envelope-circle-check"></i> Delivery status</button></div>' : '') + '</div>';
      h += '<div class="rc-seg" data-pfg>' + M.groups.map(function (g) { return '<button type="button" data-g="' + esc(g.id) + '" class="' + (g.id === S.pfGroup ? 'on' : '') + '">' + esc(g.label) + (g.kind === 'year' ? ' <small style="opacity:.75">' + esc(g.sub) + '</small>' : '') + ' <span class="n">' + g.n + '</span></button>'; }).join('') + '</div>';
      h += '<div class="rc-tiles">' + tile('fa-users', 'Ranked', ranked.length, 'of ' + M.rows.length + ' students with marks') +
        tile('fa-chart-simple', 'Group average', avg != null ? num(avg) + '%' : '–', 'overall, all subjects') +
        tile('fa-crown', 'Top of the group', best ? num(best.ov) + '%' : '–', best ? best.card.studentName : '') +
        tile('fa-book', 'Subjects', M.subKeys.length, 'taken in this group') + '</div>';
      /* overall ranking + subject leaders */
      h += '<div class="rc-pf-cols"><div class="rc-pf-box"><h4><i class="fas fa-ranking-star" style="color:#C9A23F"></i> Overall ranking · ' + esc(M.grp ? M.grp.label : '') + '</h4><div class="rc-scroll"><table class="rc-table"><thead><tr><th>#</th><th>Student</th><th>Overall</th><th style="min-width:110px"></th><th>Grade</th><th>Families</th><th></th></tr></thead><tbody>' +
        M.rows.map(function (r) {
          var p = r.pos ? r.pos.position : null;
          var g = r.ov != null ? gradeFor(r.ov, c.scale) : '';
          return '<tr class="click" data-pf-card="' + esc(r.card.id) + '"><td>' + (p ? '<span class="rc-medal' + (p <= 3 ? ' m' + p : '') + '">' + p + '</span>' : '<span style="color:#5A6E6A">–</span>') + '</td><td><b style="color:#245F5A">' + esc(r.card.studentName) + '</b>' + (M.grp && M.grp.kind === 'ks' && r.card.year != null ? ' <small style="color:#5A6E6A">Y' + r.card.year + '</small>' : '') + '</td>' +
            '<td><b>' + (r.ov != null ? num(r.ov) + '%' : '–') + '</b></td><td><div class="rc-pf-bar" title="' + esc(r.ov != null ? num(r.ov) + '% overall' : 'No marks') + '"><span style="width:' + (r.ov || 0) + '%"></span></div></td><td><b style="color:#245F5A">' + esc(g || '–') + '</b></td><td>' + (!r.card.released ? '<span class="rc-chip grey"><i class="fas fa-hourglass-half"></i> Not released</span>' : r.card.familyUpdate ? '<span class="rc-chip ok" title="Updated copy sent ' + esc(fmtDate(toDate(r.card.familyUpdate.at))) + '"><i class="fas fa-paper-plane"></i> Updated sent</span>' : '<span class="rc-chip"><i class="fas fa-check"></i> Released</span>') + '</td>' +
            '<td><button type="button" class="rc-btn sm" data-pf-pdf="' + esc(r.card.id) + '" title="Download ' + esc(r.card.studentName) + '’s report card (PDF)" aria-label="Download PDF"><i class="fas fa-file-pdf"></i></button></td></tr>';
        }).join('') + '</tbody></table></div></div>';
      h += '<div class="rc-pf-box"><h4><i class="fas fa-medal" style="color:#C9A23F"></i> Subject leaders</h4><div class="rc-lead">' + M.subKeys.map(function (k) {
        var list = M.rows.map(function (r) { var x = (r.card.subjects || {})[k]; var z = M.pickS(r.st.subjects[k]); return x && z ? { name: r.card.studentName, pct: x.pct, z: z } : null; }).filter(Boolean)
          .sort(function (a, b) { return a.z.position - b.z.position || String(a.name).localeCompare(String(b.name)); });
        if (!list.length) return '<article><b>' + esc(M.subs[k]) + '</b><small>No marks yet</small></article>';
        return '<article><b>' + esc(M.subs[k]) + '</b><small>' + list.length + ' ranked · average ' + num(list[0].z.mean) + '% · range ' + num(list[0].z.low) + '–' + num(list[0].z.top) + '%</small><ol>' +
          list.slice(0, 3).map(function (e) { return '<li><span class="rc-medal' + (e.z.position <= 3 ? ' m' + e.z.position : '') + '">' + e.z.position + '</span><span class="n">' + esc(e.name) + '</span><b>' + num(e.pct) + '%</b></li>'; }).join('') + '</ol></article>';
      }).join('') + '</div></div></div>';
      /* subject-by-subject heat table */
      var keyCells = [[90, '90+'], [80, '80–89'], [70, '70–79'], [60, '60–69'], [50, '50–59'], [40, '40–49'], [0, 'below 40']].map(function (b) { var hc = heatOf(b[0]); return '<span style="background:' + hc[0] + ';color:' + hc[1] + '">' + b[1] + '%</span>'; }).join('');
      h += '<div class="rc-pf-box"><h4><i class="fas fa-table-cells" style="color:#55BFB3"></i> Subject by subject</h4><div class="rc-heat-key" style="margin-bottom:.5rem">Mark: ' + keyCells + '<span style="margin-left:.6rem">· the small number is the position in the group</span></div><div class="rc-scroll"><table class="rc-heat"><thead><tr><th class="nm">#&nbsp; Student</th><th>Overall</th>' + M.subKeys.map(function (k) { return '<th>' + esc(M.subs[k]) + '</th>'; }).join('') + '</tr></thead><tbody>' +
        M.rows.map(function (r) {
          var oc = heatOf(r.ov);
          return '<tr><td class="nm" data-pf-card="' + esc(r.card.id) + '">' + (r.pos ? r.pos.position + '. ' : '') + esc(r.card.studentName) + '</td><td style="background:' + oc[0] + ';color:' + oc[1] + '">' + (r.ov != null ? num(r.ov) + '%' : '–') + '</td>' +
            M.subKeys.map(function (k) {
              var x = (r.card.subjects || {})[k];
              if (!x) return '<td style="color:#B8C4C1">·</td>';
              if (x.absent) return '<td style="background:#EEF1F0;color:#5A6E6A" title="Did not sit">ABS</td>';
              if (x.pct == null) return '<td style="background:#fff;color:#B7791F;border:1px dashed #E5D3A8" title="' + esc(x.markState === 'ungraded' ? 'Not graded yet' : 'No exam') + '">' + (x.markState === 'ungraded' ? 'TBC' : '–') + '</td>';
              var z = M.pickS(r.st.subjects[k]), hc = heatOf(x.pct);
              return '<td style="background:' + hc[0] + ';color:' + hc[1] + '" title="' + esc(r.card.studentName + ' · ' + M.subs[k] + ': ' + num(x.pct) + '%' + (z ? ', ' + ordinal(z.position) + ' of ' + z.of + ' (average ' + num(z.mean) + '%)' : '')) + '">' + num(x.pct) + '%' + (z ? '<small>' + ordinal(z.position) + '</small>' : '') + '</td>';
            }).join('') + '</tr>';
        }).join('') + '</tbody></table></div></div>';
      return h + '</div>';
    }
    function bindPerformance(c, cards) {
      [].forEach.call(root.querySelectorAll('[data-g]'), function (b) { b.onclick = function () { S.pfGroup = b.dataset.g; render(); }; });
      [].forEach.call(root.querySelectorAll('[data-pf-card]'), function (r) {
        r.onclick = function () {
          var M = pfModel(c, cards), list = M.rows.map(function (x) { return x.card; });
          var idx = list.findIndex(function (x) { return x.id === r.dataset.pfCard; });
          openCard({ list: list, index: idx, who: { uid: opts.uid, name: opts.name || 'Studio Desk', role: 'admin' }, cycle: c,
            mineOf: function (card) { return subjectsOf(card).map(function (s) { return s.key; }); }, highlightOf: function () { return []; },
            standingOf: function (card) { return standingsOf(S.cards, c.standingsHidden === true)[card.id] || null; },
            savedSig: function () { return S.sig; }, setSavedSig: function (x) { S.sig = x; }, onOpenExams: opts.onOpenExams || null });
        };
      });
      var sw = root.querySelector('[data-pf-show]');
      if (sw) sw.onchange = function () {
        var show = sw.checked; sw.disabled = true;
        call('standings', { cycleId: c.id, hidden: !show }).then(function (r) { toast(show ? 'Positions are shown to families (' + r.cards + ' cards).' : 'Positions are hidden from families.'); })
          .catch(function (e) { sw.checked = !show; alertBox(errText(e), 'Positions', 'error'); }).then(function () { sw.disabled = false; });
      };
      var rf = root.querySelector('[data-pf-refresh]');
      if (rf) rf.onclick = function () { busy(rf, 'Updating…', call('standings', { cycleId: c.id }).then(function (r) { toast('Positions updated on ' + r.written + ' of ' + r.cards + ' cards.'); })); };
      [].forEach.call(root.querySelectorAll('[data-pf-pdf]'), function (b) { b.onclick = function (e) { e.stopPropagation(); downloadPdf(b.dataset.pfPdf, b); }; });
      [].forEach.call(root.querySelectorAll('[data-pf-send]'), function (b) {
        b.onclick = function () {
          var M = pfModel(c, cards), all = b.dataset.pfSend === 'all';
          var ids = (all ? cards : M.rows.map(function (r) { return r.card; })).filter(function (x) { return x.released; }).map(function (x) { return x.id; });
          if (!ids.length) return;
          var where = all ? 'every released card in this period' : (M.grp ? M.grp.label : 'this group');
          confirmBox('Send the updated report card to ' + ids.length + ' student' + (ids.length === 1 ? '' : 's') + ' and their parents (' + where + ')? Each gets a bell and an email with the new PDF.' + (c.standingsHidden === true ? ' Positions are hidden for this period, so the cards show marks only.' : ''), { title: 'Send updated report cards', confirmLabel: 'Send ' + ids.length }).then(function (ok) {
            if (!ok) return;
            var round = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
            busy(b, 'Sending…', call('sendUpdated', { cycleId: c.id, cardIds: all ? null : ids, round: round }).then(function (r) {
              alertBox('Updated report cards for ' + r.cards + ' student' + (r.cards === 1 ? '' : 's') + ': ' + r.sent + ' message' + (r.sent === 1 ? '' : 's') + ' sent' + (r.held ? ', ' + r.held + ' held by developer mode' : '') + (r.failed ? ', ' + r.failed + ' will be retried automatically' : '') + '. Families see the update on their dashboard straight away.', 'Sent', 'success');
            }));
          });
        };
      });
      var dl = root.querySelector('[data-pf-dlall]');
      if (dl) dl.onclick = function () {
        var M = pfModel(c, cards), list = M.rows.map(function (r) { return r.card.id; }), i = 0, old = dl.innerHTML;
        dl.disabled = true;
        (function next() {
          if (i >= list.length) { dl.disabled = false; dl.innerHTML = old; toast(list.length + ' report card' + (list.length === 1 ? '' : 's') + ' downloaded.'); return; }
          dl.innerHTML = '<i class="fas fa-spinner fa-spin"></i> ' + (i + 1) + ' of ' + list.length + '…';
          firebase.functions().httpsCallable('examReportCardPdf')({ cardId: list[i] }).then(function (r) { downloadB64(r.data.base64, r.data.fileName); i++; setTimeout(next, 400); })
            .catch(function (e) { dl.disabled = false; dl.innerHTML = old; alertBox('Stopped at ' + (i + 1) + ' of ' + list.length + ': ' + errText(e), 'Download', 'error'); });
        })();
      };
      var ds = root.querySelector('[data-pf-status]');
      if (ds) ds.onclick = function () {
        busy(ds, 'Checking…', call('deliveries', { cycleId: c.id }).then(function (r) {
          alertBox(r.sent + ' sent · ' + r.pending + ' waiting · ' + r.failed + ' to retry · ' + r.held + ' held · ' + r.gave_up + ' gave up. These count every report card message in this period (first release and updates).', 'Delivery status', 'info');
        }));
      };
      var cv = root.querySelector('[data-pf-csv]');
      if (cv) cv.onclick = function () {
        var M = pfModel(c, cards);
        var q = function (v) { v = v == null ? '' : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
        var lines = [['Position', 'Student', 'Key Stage', 'Year', 'Overall %'].concat(M.subKeys.reduce(function (a, k) { return a.concat([M.subs[k] + ' %', M.subs[k] + ' position']); }, []))];
        M.rows.forEach(function (r) {
          lines.push([r.pos ? r.pos.position : '', r.card.studentName, ksShort(r.card.keyStage), r.card.year, r.ov].concat(M.subKeys.reduce(function (a, k) {
            var x = (r.card.subjects || {})[k], z = M.pickS(r.st.subjects[k]);
            return a.concat([x ? (x.absent ? 'ABS' : x.pct) : '', z ? z.position + ' of ' + z.of : '']);
          }, [])));
        });
        var blob = new Blob(['\ufeff' + lines.map(function (l) { return l.map(q).join(','); }).join('\r\n')], { type: 'text/csv' });
        var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = (c.title + ' - ' + (M.grp ? M.grp.label : 'positions')).replace(/[^\w\- ]+/g, '') + '.csv';
        document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
      };
    }
    function tutorsTable(cards) {
      var T = {};
      cards.forEach(function (x) {
        subjectsOf(x).forEach(function (s) {
          var id = s.tutorId || '_none';
          var t = T[id] = T[id] || { id: id, name: s.tutorId ? (s.tutorName || 'Tutor') : 'No tutor assigned', students: {}, total: 0, done: 0, draft: 0, ungraded: 0, last: 0, subjects: {} };
          t.students[x.studentId] = 1; t.total++; t.subjects[s.subjectName] = 1;
          if (s.state === 'submitted') { t.done++; var ms = toDate(s.submittedAt); if (ms && ms.getTime() > t.last) t.last = ms.getTime(); }
          else { if (s.state === 'draft') t.draft++; if (s.markState === 'ungraded' && !s.absent) t.ungraded++; }
        });
      });
      var rows = Object.keys(T).map(function (k) { return T[k]; }).sort(function (a, b) { return (a.done / a.total) - (b.done / b.total) || a.name.localeCompare(b.name); });
      if (!rows.length) return '<div class="rc-empty">No tutors on this report.</div>';
      return '<div class="rc-scroll"><table class="rc-table"><thead><tr><th>Tutor</th><th>Subjects</th><th>Students</th><th>Signed and remarked</th><th>Still to do</th><th>Last submitted</th><th></th></tr></thead><tbody>' +
        rows.map(function (t) {
          var p = Math.round(t.done / t.total * 100), left = t.total - t.done;
          return '<tr class="click" data-tutor="' + esc(t.id === '_none' ? '' : t.id) + '"><td><b style="color:#245F5A">' + esc(t.name) + '</b></td><td style="font-size:.76rem;color:#5A6E6A">' + esc(Object.keys(t.subjects).sort().join(', ')) + '</td><td>' + Object.keys(t.students).length + '</td>' +
            '<td style="min-width:150px"><div class="rc-prog"><span style="width:' + p + '%"></span></div><small style="color:#5A6E6A">' + t.done + ' of ' + t.total + ' (' + p + '%)</small></td>' +
            '<td>' + (left ? '<span class="rc-chip warn">' + left + ' left</span>' + (t.ungraded ? ' <span class="rc-chip red">' + t.ungraded + ' not graded</span>' : '') + (t.draft ? ' <span class="rc-chip grey">' + t.draft + ' draft' + (t.draft === 1 ? '' : 's') + '</span>' : '') : '<span class="rc-chip ok"><i class="fas fa-circle-check"></i> All signed</span>') + '</td>' +
            '<td style="font-size:.78rem">' + (t.last ? esc(fmtDate(new Date(t.last))) : '–') + '</td><td><span class="rc-btn sm ghost">Students <i class="fas fa-chevron-right"></i></span></td></tr>';
        }).join('') + '</tbody></table></div>';
    }
    function bindHead(c) {
      var b = root.querySelector('[data-back]'); if (b) b.onclick = function () { if (S.unsubK) { S.unsubK(); S.unsubK = null; } S.cycleId = null; F = {}; render(); };
      var sy = root.querySelector('[data-sync]'); if (sy) sy.onclick = function () { busy(sy, 'Updating…', call('sync', { cycleId: c.id }).then(function (r) { toast('Updated: ' + r.students + ' students, ' + r.marked + ' subjects with marks' + (r.tutorsTold ? ', ' + r.tutorsTold + ' tutors told' : '') + '.'); })); };
      var sa = root.querySelector('[data-signall]'); if (sa) sa.onclick = function () {
        if (!S.sig) { alertBox('Save your signature first: open one card, sign it with "Remember my signature" ticked, then use this button for the rest.', 'Signature needed'); return; }
        var n = S.cards.filter(function (x) { return x.status === 'principal'; }).length;
        confirmBox('Sign and stamp ' + n + ' report card' + (n === 1 ? '' : 's') + ' with your saved signature and today’s date? Remarks you have written stay; cards without remarks are signed without them.', { confirmLabel: 'Sign and stamp', title: 'Sign and stamp all' }).then(function (ok) {
          if (!ok) return;
          busy(sa, 'Signing…', call('signAll', { cycleId: c.id, stamp: true }).then(function (r) { toast(r.signed + ' report card' + (r.signed === 1 ? '' : 's') + ' signed and stamped.'); }));
        });
      };
      var rl = root.querySelector('[data-release]'); if (rl) rl.onclick = function () { releaseDialog(c); };
      var ro = root.querySelector('[data-reopen]'); if (ro) ro.onclick = function () { busy(ro, 'Opening…', call('close', { cycleId: c.id, reopen: true })); };
      var mo = root.querySelector('[data-more]'); if (mo) mo.onclick = function () { moreDialog(c); };
      var ed = root.querySelector('[data-edit]'); if (ed) ed.onclick = function () { editDialog(c); };
    }
    function busy(btn, text, p) {
      var old = btn.innerHTML; btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> ' + text;
      return p.catch(function (e) { alertBox(errText(e), 'Report cards', 'error'); }).then(function () { if (document.body.contains(btn)) { btn.disabled = false; btn.innerHTML = old; } });
    }

    function releaseDialog(c) {
      var ready = S.cards.filter(function (x) { return x.status === 'ready'; });
      var notReady = S.cards.filter(function (x) { return x.status === 'tutors' || x.status === 'principal'; });
      var m = modal('Release report cards',
        '<div class="rc-note ok"><i class="fas fa-paper-plane"></i><div><b>' + ready.length + ' report card' + (ready.length === 1 ? '' : 's') + '</b> signed and stamped will be released now. Each student and their parents get a notification and an email with the PDF, and the card appears in their Exams tab.</div></div>' +
        (notReady.length ? '<div class="rc-note warn"><i class="fas fa-hourglass-half"></i><div><b>' + notReady.length + ' not ready</b> stay back and can be released later: ' + esc(notReady.slice(0, 12).map(function (x) { return x.studentName; }).join(', ')) + (notReady.length > 12 ? ' and ' + (notReady.length - 12) + ' more' : '') + '.</div></div>' : '') +
        '<div class="rc-note"><i class="fas fa-shield-halved"></i><div>Emails that fail are retried automatically for the next few hours, so nobody is missed. A released card can no longer be changed.</div></div>',
        '<span class="rc-err" style="color:#C0392B;font-size:.8rem;font-weight:700;margin-right:auto"></span><button type="button" class="rc-btn" data-x>Cancel</button><button type="button" class="rc-btn pri" data-go><i class="fas fa-paper-plane"></i> Release ' + ready.length + ' now</button>');
      m.foot.querySelector('[data-x]').onclick = m.close;
      m.foot.querySelector('[data-go]').onclick = function () {
        var btn = this; btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Releasing and sending…';
        call('release', { cycleId: c.id }).then(function (r) {
          m.close();
          alertBox(r.released + ' report card' + (r.released === 1 ? '' : 's') + ' released. ' + r.sent + ' email' + (r.sent === 1 ? '' : 's') + ' sent so far' + (r.queued > r.sent ? '; the rest go out over the next minutes and are retried if they fail.' : '.') + (r.notReady && r.notReady.length ? '\n\nStill not ready: ' + r.notReady.length + '.' : ''), 'Report cards released', 'success');
        }).catch(function (e) { m.foot.querySelector('.rc-err').textContent = errText(e); btn.disabled = false; btn.innerHTML = '<i class="fas fa-paper-plane"></i> Try again'; });
      };
    }

    /* The whole student did not do the exams: their card goes, and syncs never bring it back. */
    function excludeStudent(c, x, btn) {
      var first = String(x.studentName || 'This student').split(/\s+/)[0];
      confirmBox('Mark ' + (x.studentName || 'this student') + ' as not having done the exams? Their report card is removed completely, with any comments and signatures on it. Updating students and marks will not bring it back; you can restore ' + first + ' later from this period.', { confirmLabel: 'Remove student', title: 'Did not do the exams' }).then(function (ok) {
        if (!ok) return;
        busy(btn, 'Removing…', call('excludeStudent', { cycleId: c.id, studentId: x.studentId, studentName: x.studentName }).then(function () { toast(first + ' removed from ' + c.title + '.'); }));
      });
    }
    function removedDialog(c) {
      var ex = c.excluded || {};
      var ids = Object.keys(ex).sort(function (a, b) { return String(ex[a].name).localeCompare(String(ex[b].name)); });
      var closed = c.status === 'closed';
      var m = modal('Removed students',
        '<div class="rc-note"><i class="fas fa-user-slash"></i><div>These students did not do the exams, so they have no report card in this period.' + (closed ? '' : ' Restore one to make their card again from the marks they have.') + '</div></div>' +
        (ids.length ? '<div class="rc-list">' + ids.map(function (id) {
          var r = ex[id] || {}, at = toDate(r.at);
          return '<div class="rc-row" style="cursor:default"><div class="rc-av">' + esc(initials(r.name)) + '</div><div style="min-width:0"><div class="nm">' + esc(r.name || 'Student') + '</div><div class="mt">' + esc(['Removed' + (r.byName ? ' by ' + r.byName : ''), at ? fmtDate(at) : ''].filter(Boolean).join(' · ')) + '</div></div>' +
            '<div class="end">' + (closed ? '' : '<button type="button" class="rc-btn sm" data-restore="' + esc(id) + '"><i class="fas fa-rotate-left"></i> Restore</button>') + '</div></div>';
        }).join('') + '</div>' : '<div class="rc-empty">No students removed.</div>'),
        '<button type="button" class="rc-btn pri" data-x>Done</button>');
      m.foot.querySelector('[data-x]').onclick = m.close;
      [].forEach.call(m.body.querySelectorAll('[data-restore]'), function (b) {
        b.onclick = function () {
          busy(b, 'Restoring…', call('excludeStudent', { cycleId: c.id, studentId: b.dataset.restore, undo: true }).then(function (r) {
            m.close(); toast((ex[b.dataset.restore] || {}).name + (r.back ? ' is back with a report card.' : ' restored. They have no subjects in this period, so no card was made.'));
          }));
        };
      });
    }
    function moreDialog(c) {
      var closed = c.status === 'closed';
      var m = modal('Delivery and closing',
        '<div class="rc-panel" style="background:#F1F9F7"><h4><i class="fas fa-envelope-circle-check" style="color:#55BFB3"></i> Delivery to families</h4><div data-deliv style="font-size:.82rem;color:#5A6E6A">Checking…</div></div>' +
        (closed ? '<div class="rc-note"><i class="fas fa-lock"></i><div>This report period is closed. Reopen it to update marks, sign or release more cards.</div></div>' :
          '<div class="rc-note"><i class="fas fa-box-archive"></i><div><b>When this report period is over</b>, close it. It moves to Past report periods (nothing is deleted, released cards stay with families) and you generate a new one for the next exams.</div></div>'),
        '<span class="rc-err" style="color:#C0392B;font-size:.8rem;font-weight:700;margin-right:auto"></span>' + (closed ? '<button type="button" class="rc-btn" data-reopen><i class="fas fa-lock-open"></i> Reopen</button>' : '<button type="button" class="rc-btn danger" data-close><i class="fas fa-box-archive"></i> Close this report period</button>') + '<button type="button" class="rc-btn pri" data-x>Done</button>');
      m.foot.querySelector('[data-x]').onclick = m.close;
      call('deliveries', { cycleId: c.id }).then(function (d) {
        var box = m.body.querySelector('[data-deliv]'); if (!box) return;
        var bad = (d.failed || 0) + (d.gave_up || 0);
        if (!d.sent && !d.pending && !bad && !d.held) { box.textContent = 'Nothing has been released yet. When you release, each family’s email is tracked here.'; return; }
        box.innerHTML = '<div class="rc-chips"><span class="rc-chip ok">' + d.sent + ' sent</span><span class="rc-chip grey">' + d.pending + ' waiting</span>' + (d.held ? '<span class="rc-chip gold">' + d.held + ' held by developer mode</span>' : '') + (bad ? '<span class="rc-chip red">' + bad + ' failed (retrying)</span>' : '') + '</div>' +
          (bad ? '<button type="button" class="rc-btn sm" data-retry style="margin-top:.5rem"><i class="fas fa-rotate"></i> Retry failed emails now</button>' : '');
        var rb = box.querySelector('[data-retry]'); if (rb) rb.onclick = function () { busy(rb, 'Retrying…', call('retry', { cycleId: c.id }).then(function (r) { toast(r.sent + ' sent.'); })); };
      }).catch(function () { var box = m.body.querySelector('[data-deliv]'); if (box) box.textContent = 'Could not check deliveries.'; });
      var cl = m.foot.querySelector('[data-close]'); if (cl) cl.onclick = function () { closePeriod(c, m); };
      var ro = m.foot.querySelector('[data-reopen]'); if (ro) ro.onclick = function () { busy(ro, 'Opening…', call('close', { cycleId: c.id, reopen: true }).then(function () { m.close(); toast('Report period reopened.'); })); };
    }
    function closePeriod(c, m) {
      var unreleased = c.id === S.cycleId ? S.cards.filter(function (x) { return !x.released; }).length : Math.max(0, ((c.counts || {}).students || 0) - ((c.counts || {}).released || 0));
      confirmBox((unreleased ? unreleased + ' report card' + (unreleased === 1 ? ' has' : 's have') + ' not been released and will stay unreleased. ' : '') + 'Close "' + c.title + '"? You can reopen it later from Past report periods.', { confirmLabel: 'Close it', title: 'Close report period' }).then(function (ok) {
        if (!ok) return;
        call('close', { cycleId: c.id }).then(function () {
          if (m) m.close();
          if (S.cycleId === c.id) { if (S.unsubK) { S.unsubK(); S.unsubK = null; } S.cycleId = null; render(); }
          toast('Report period closed.');
        }).catch(function (e) { if (m) m.foot.querySelector('.rc-err').textContent = errText(e); else alertBox(errText(e), 'Report cards', 'error'); });
      });
    }
    /* Edit a report period: every detail, including the exams it covers. */
    function editDialog(c) {
      var sel = function (v, opts) { return opts.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (String(v) === String(o[0]) ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join(''); };
      var terms = ['Term 1', 'Term 2', 'Term 3']; if (c.term && terms.indexOf(c.term) === -1) terms.push(c.term);
      var m = modal('Edit report period',
        '<div class="rc-grid2">' +
        '<div class="rc-f" style="grid-column:1/-1"><label for="eT">Title</label><input id="eT" data-k="title" maxlength="120" value="' + esc(c.title) + '"></div>' +
        '<div class="rc-f"><label>Term</label><select data-k="term">' + sel(c.term || 'Term 1', terms.map(function (t) { return [t, t]; })) + '</select></div>' +
        '<div class="rc-f"><label>Academic year</label><input data-k="academicYear" maxlength="20" value="' + esc(c.academicYear || '') + '"></div>' +
        '<div class="rc-f"><label>Which exams</label><select data-k="examType">' + sel(c.examType || 'all', [['End of Term', 'End of Term exams'], ['Midterm', 'Midterm exams'], ['all', 'All exams in these dates']]) + '</select></div>' +
        '<div class="rc-f"><label>Grading scale</label><select data-k="scale">' + sel(c.scale === 'numbers' ? 'numbers' : 'letters', [['letters', 'A* to U'], ['numbers', '9 to 1']]) + '</select></div>' +
        '<div class="rc-f"><label>First exam date</label><input type="date" data-k="from" value="' + esc(c.from || '') + '"></div>' +
        '<div class="rc-f"><label>Last exam date</label><input type="date" data-k="to" value="' + esc(c.to || '') + '"></div>' +
        '<div class="rc-f"><label>Tutors submit by</label><input type="date" data-k="tutorDeadline" value="' + esc(c.tutorDeadline || '') + '"></div>' +
        '<div class="rc-f"><label>Next term begins</label><input type="date" data-k="nextTermBegins" value="' + esc(c.nextTermBegins || '') + '"></div>' +
        '<div class="rc-f"><label>Principal</label><input data-k="principalName" maxlength="80" value="' + esc(c.principalName || 'Sir Anthony Ngari') + '"></div>' +
        '<div class="rc-f"><label>Principal’s title</label><input data-k="principalTitle" maxlength="60" value="' + esc(c.principalTitle || 'Principal') + '"></div></div>' +
        '<div class="rc-note" data-warnmarks hidden><i class="fas fa-rotate"></i><div>The exams this report covers have changed, so marks are worked out again for every subject not yet submitted. Comments, signatures and submitted subjects are kept.</div></div>' +
        '<div class="rc-note" data-warnscale hidden><i class="fas fa-ranking-star"></i><div>Every grade is re-lettered on the new scale. Percentages do not change.</div></div>' +
        '<div class="rc-note"><i class="fas fa-shield-halved"></i><div>Released report cards keep what families received. Every other card shows the new details straight away.</div></div>',
        '<span class="rc-err" style="color:#C0392B;font-size:.8rem;font-weight:700;margin-right:auto"></span><button type="button" class="rc-btn" data-x>Cancel</button><button type="button" class="rc-btn pri" data-save><i class="fas fa-floppy-disk"></i> Save changes</button>', true);
      function read() { var p = {}; [].forEach.call(m.body.querySelectorAll('[data-k]'), function (el) { p[el.dataset.k] = el.value.trim(); }); return p; }
      function warn() {
        var p = read();
        m.body.querySelector('[data-warnmarks]').hidden = !(p.examType !== (c.examType || 'all') || p.from !== (c.from || '') || p.to !== (c.to || ''));
        m.body.querySelector('[data-warnscale]').hidden = p.scale === (c.scale === 'numbers' ? 'numbers' : 'letters');
      }
      [].forEach.call(m.body.querySelectorAll('[data-k]'), function (el) { el.addEventListener('change', warn); el.addEventListener('input', warn); });
      m.foot.querySelector('[data-x]').onclick = m.close;
      m.foot.querySelector('[data-save]').onclick = function () {
        var p = read(), err = m.foot.querySelector('.rc-err');
        if (!p.title) { err.textContent = 'Give the report period a title.'; return; }
        if (!p.from || !p.to) { err.textContent = 'Choose the first and last exam dates.'; return; }
        if (p.to < p.from) { err.textContent = 'The last exam date must be on or after the first.'; return; }
        err.textContent = '';
        var btn = this, old = btn.innerHTML; btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Saving…';
        call('settings', { cycleId: c.id, patch: p }).then(function (r) {
          m.close();
          toast(r && r.marksRecalculated ? 'Saved. Marks worked out again for the new exams.' : 'Saved.');
        }).catch(function (e) { err.textContent = errText(e); btn.disabled = false; btn.innerHTML = old; });
      };
    }

    function generateDialog() {
      var now = new Date(), y = now.getFullYear(), ay = now.getMonth() >= 7 ? y + '/' + String(y + 1).slice(2) : (y - 1) + '/' + String(y).slice(2);
      var term = now.getMonth() >= 8 || now.getMonth() === 0 ? 'Term 1' : (now.getMonth() <= 3 ? 'Term 2' : 'Term 3');
      var from = new Date(now.getTime() - 21 * 86400000);
      var f0 = from.getFullYear() + '-' + String(from.getMonth() + 1).padStart(2, '0') + '-' + String(from.getDate()).padStart(2, '0');
      var kss = keyStages();
      var m = modal('Generate report cards',
        '<div class="rc-note"><i class="fas fa-circle-info"></i><div>One report card per active student, with a row for every subject they take. Marks are filled in from the exams of this type and dates that tutors have graded. Tutors are told once; nobody else is notified until you release.</div></div>' +
        '<div class="rc-grid2">' +
        '<div class="rc-f" style="grid-column:1/-1"><label for="gT">Title</label><input id="gT" maxlength="120" placeholder="End of ' + term + ' Report ' + y + '" value="End of ' + term + ' Report ' + y + '"></div>' +
        '<div class="rc-f"><label>Term</label><select id="gTerm">' + ['Term 1', 'Term 2', 'Term 3'].map(function (t) { return '<option' + (t === term ? ' selected' : '') + '>' + t + '</option>'; }).join('') + '</select></div>' +
        '<div class="rc-f"><label>Academic year</label><input id="gAY" maxlength="20" value="' + ay + '"></div>' +
        '<div class="rc-f"><label>Which exams</label><select id="gType"><option value="End of Term">End of Term exams</option><option value="Midterm">Midterm exams</option><option value="all">All exams in these dates</option></select></div>' +
        '<div class="rc-f"><label>Grading scale</label><select id="gScale"><option value="letters">A* to U (A* 90+, A 80+ …)</option><option value="numbers">9 to 1 (9 is 90+ …)</option></select></div>' +
        '<div class="rc-f"><label>First exam date</label><input type="date" id="gFrom" value="' + f0 + '"></div>' +
        '<div class="rc-f"><label>Last exam date</label><input type="date" id="gTo" value="' + todayStr() + '"></div>' +
        '<div class="rc-f" style="grid-column:1/-1"><label>Key Stages <span style="text-transform:none;font-weight:600">(none ticked = all)</span></label><div class="rc-pick" id="gKS">' + kss.map(function (k) { return '<label><input type="checkbox" value="' + esc(k) + '"> ' + esc(ksShort(k)) + '</label>'; }).join('') + '</div></div>' +
        '<div class="rc-f" style="grid-column:1/-1"><label>Years <span style="text-transform:none;font-weight:600">(none ticked = every Year)</span></label><div class="rc-pick" id="gY"></div></div>' +
        '<div class="rc-f"><label>Tutors submit by</label><input type="date" id="gDL"></div>' +
        '<div class="rc-f"><label>Next term begins (optional)</label><input type="date" id="gNT"></div>' +
        '<div class="rc-f"><label>Principal</label><input id="gP" maxlength="80" value="Sir Anthony Ngari"></div>' +
        '<div class="rc-f"><label>Principal’s title</label><input id="gPT" maxlength="60" value="Principal"></div>' +
        '</div><div data-preview></div>',
        '<span class="rc-err" style="color:#C0392B;font-size:.8rem;font-weight:700;margin-right:auto"></span><button type="button" class="rc-btn" data-pv><i class="fas fa-eye"></i> Preview</button><button type="button" class="rc-btn pri" data-go><i class="fas fa-wand-magic-sparkles"></i> Generate</button>', true);
      var err = m.foot.querySelector('.rc-err');
      function years() {
        var picked = [].map.call(m.body.querySelectorAll('#gKS input:checked'), function (i) { return i.value; });
        var src = picked.length ? picked : kss;
        var ys = []; src.forEach(function (k) { yearsOf(k).forEach(function (n) { if (ys.indexOf(n) === -1) ys.push(n); }); });
        ys.sort(function (a, b) { return a - b; });
        var had = [].map.call(m.body.querySelectorAll('#gY input:checked'), function (i) { return Number(i.value); });
        m.body.querySelector('#gY').innerHTML = ys.map(function (n) { return '<label><input type="checkbox" value="' + n + '"' + (had.indexOf(n) !== -1 ? ' checked' : '') + '> Year ' + n + '</label>'; }).join('');
      }
      years();
      m.body.querySelector('#gKS').onchange = years;
      m.body.querySelector('#gTerm').onchange = function () { var t = m.body.querySelector('#gT'); t.value = t.value.replace(/Term \d/, this.value); };
      function read() {
        return {
          title: m.body.querySelector('#gT').value.trim(), term: m.body.querySelector('#gTerm').value, academicYear: m.body.querySelector('#gAY').value.trim(),
          examType: m.body.querySelector('#gType').value, scale: m.body.querySelector('#gScale').value,
          from: m.body.querySelector('#gFrom').value, to: m.body.querySelector('#gTo').value,
          keyStages: [].map.call(m.body.querySelectorAll('#gKS input:checked'), function (i) { return i.value; }),
          years: [].map.call(m.body.querySelectorAll('#gY input:checked'), function (i) { return Number(i.value); }),
          tutorDeadline: m.body.querySelector('#gDL').value, nextTermBegins: m.body.querySelector('#gNT').value,
          principalName: m.body.querySelector('#gP').value.trim(), principalTitle: m.body.querySelector('#gPT').value.trim()
        };
      }
      function check(d) {
        if (!d.title) return 'Give the report period a title.';
        if (!d.from || !d.to) return 'Choose the first and last exam dates.';
        if (d.to < d.from) return 'The last exam date must be on or after the first.';
        return '';
      }
      m.foot.querySelector('[data-pv]').onclick = function () {
        var d = read(), why = check(d); err.textContent = why; if (why) return;
        var btn = this, pv = m.body.querySelector('[data-preview]');
        busy(btn, 'Checking…', call('generate', Object.assign({ dryRun: true }, d)).then(function (r) {
          pv.innerHTML = '<div class="rc-panel" style="background:#F1F9F7"><h4><i class="fas fa-eye" style="color:#55BFB3"></i> What will be generated</h4><div class="rc-chips"><span class="rc-chip">' + r.students + ' students</span><span class="rc-chip">' + r.subjects + ' subject rows</span><span class="rc-chip ok">' + r.marked + ' with marks</span>' +
            (r.ungraded ? '<span class="rc-chip warn">' + r.ungraded + ' exams not graded yet</span>' : '') + (r.noExam ? '<span class="rc-chip grey">' + r.noExam + ' with no exam</span>' : '') + '<span class="rc-chip">' + r.tutors + ' tutors to tell</span>' + (r.noTutor ? '<span class="rc-chip red">' + r.noTutor + ' subjects with no tutor</span>' : '') + '</div>' +
            (r.noTutor ? '<div class="rc-note warn" style="margin-top:.5rem"><i class="fas fa-triangle-exclamation"></i><div>Subjects with no tutor assigned can be completed by the Studio Desk from the card, or assign a tutor in Students and press <b>Update students and marks</b>.</div></div>' : '') +
            (r.sample && r.sample.length ? '<div style="font-size:.76rem;color:#5A6E6A;margin-top:.4rem">For example: ' + esc(r.sample.join(', ')) + '</div>' : '') + '</div>';
        }));
      };
      m.foot.querySelector('[data-go]').onclick = function () {
        var d = read(), why = check(d); err.textContent = why; if (why) return;
        var btn = this;
        busy(btn, 'Generating…', call('generate', d).then(function (r) {
          m.close();
          alertBox(r.students + ' report cards generated. ' + (r.tutorsTold || 0) + ' tutor' + (r.tutorsTold === 1 ? ' has' : 's have') + ' been asked to check grades, comment and sign.', 'Report cards generated', 'success');
          open(r.cycleId);
        }));
      };
    }
    return { destroy: function () { if (S.unsubC) S.unsubC(); if (S.unsubK) S.unsubK(); } };
  }

  /* ---------------------------------------------------------- student / parent */
  var viewers = [];
  function mountViewer(host, opts) {
    style();
    opts = opts || {};
    var V = { host: host, opts: opts, unsub: null, sid: null };
    viewers = viewers.filter(function (v) { return document.body.contains(v.host) && v.host !== host; });
    viewers.push(V);
    refresh(V);
    return { refresh: function () { refresh(V); } };
  }
  function childOf(o) { return typeof o.childId === 'function' ? o.childId() : o.childId; }
  function refresh(V) {
    var o = V.opts;
    var sid = o.role === 'parent' ? childOf(o) : o.uid;
    if (V.unsub && V.sid === sid) return;
    if (V.unsub) { V.unsub(); V.unsub = null; }
    V.sid = sid;
    if (!sid) { V.host.innerHTML = ''; return; }
    V.host.innerHTML = '<div class="rc rc-viewer"></div>';
    var root = V.host.firstChild;
    V.unsub = FS().collection('reportCards').where('studentId', '==', sid).where('released', '==', true).onSnapshot(function (snap) {
      var list = snap.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); }).sort(function (a, b) { return (toDate(b.releasedAt) || 0) - (toDate(a.releasedAt) || 0); });
      if (!list.length) { root.innerHTML = o.hideEmpty ? '' : '<div class="rc-bar"><div><h3><i class="fas fa-award" style="color:#C9A23F"></i> Report cards</h3></div></div><div class="rc-empty" style="padding:1rem"><i class="fas fa-award"></i>Report cards appear here when the Studio Desk releases them.</div>'; return; }
      root.innerHTML = '<div class="rc-bar"><div><h3><i class="fas fa-award" style="color:#C9A23F"></i> Report cards</h3><div class="sub">Signed by the Principal, with every tutor’s comment. View them here or download the PDF.</div></div></div>' +
        list.map(function (c) {
          var ov = c.overall || {};
          var pl = c.standing && !c.standing.hidden ? (c.standing.year || c.standing.keyStage) : null, plIn = c.standing && (c.standing.year ? c.standing.yearLabel : c.standing.keyStageLabel);
          return '<div class="rc-vc"><div class="ic"><i class="fas fa-award"></i></div><div class="t"><b>' + esc(c.cycleTitle || 'Report card') + '</b><small>' + esc([c.term, c.academicYear, c.releasedAt ? 'Released ' + fmtDate(toDate(c.releasedAt)) : '', c.familyUpdate && c.familyUpdate.at ? 'Updated ' + fmtDate(toDate(c.familyUpdate.at)) : ''].filter(Boolean).join(' · ')) + '</small>' +
            (pl && pl.of > 1 ? '<small style="color:#245F5A;font-weight:800"><i class="fas fa-ranking-star"></i> ' + esc(ordinal(pl.position) + ' of ' + pl.of + ' overall' + (plIn ? ' in ' + plIn : '')) + '</small>' : '') + '</div>' +
            '<div class="ov"><b>' + (ov.pct != null ? Math.round(ov.pct) + '%' : '–') + '</b><small>' + (ov.grade ? 'Grade ' + esc(ov.grade) : 'Overall') + '</small></div>' +
            '<div style="display:flex;gap:.4rem;flex-wrap:wrap"><button type="button" class="rc-btn sm" data-view="' + esc(c.id) + '"><i class="fas fa-eye"></i> View</button><button type="button" class="rc-btn sm pri" data-pdf="' + esc(c.id) + '"><i class="fas fa-file-pdf"></i> Download PDF</button></div></div>';
        }).join('');
      [].forEach.call(root.querySelectorAll('[data-pdf]'), function (b) { b.onclick = function () { downloadPdf(b.dataset.pdf, b); }; });
      [].forEach.call(root.querySelectorAll('[data-view]'), function (b) {
        b.onclick = function () {
          var card = list.filter(function (x) { return x.id === b.dataset.view; })[0];
          var sh = sheet({}); sh.el.classList.add('rc');
          sh.head.innerHTML = '<b>' + esc(card.cycleTitle || 'Report card') + '</b><small>' + esc(card.studentName || '') + '</small>';
          sh.tools.innerHTML = '<button type="button" class="rc-btn sm pri" data-pdf><i class="fas fa-file-pdf"></i> Download PDF</button>';
          sh.tools.querySelector('[data-pdf]').onclick = function () { downloadPdf(card.id, this); };
          sh.body.classList.add('one');
          sh.body.innerHTML = '<div class="rc-paperwrap" style="max-width:900px;margin:0 auto;width:100%"><div class="rc-empty" style="border:0"><i class="fas fa-spinner fa-spin"></i>Opening…</div></div>';
          loadInk(card.id).then(function (ink) {
            sh.body.querySelector('.rc-paperwrap').innerHTML = cardHtml(card, card.cycleInfo || { title: card.cycleTitle, term: card.term, academicYear: card.academicYear }, ink, {});
          });
        };
      });
    }, function (e) { root.innerHTML = ''; console.warn('report cards:', e.message || e); });
  }
  function refreshAll() { viewers.forEach(function (v) { if (document.body.contains(v.host)) refresh(v); }); }

  document.addEventListener('keydown', function (e) {
    var t = e.target;
    if ((e.key === 'Enter' || e.key === ' ') && t && t.classList && (t.classList.contains('rc-row') || t.classList.contains('rc-pc'))) { e.preventDefault(); if (t.classList.contains('rc-pc')) { var ob = t.querySelector('[data-pa="open"]'); if (ob) ob.click(); } else t.click(); }
    if (e.key === 'Escape') [].forEach.call(document.querySelectorAll('.rc-more[open]'), function (d) { d.removeAttribute('open'); });
  });
  /* One open More menu at a time; a click elsewhere closes it. */
  document.addEventListener('click', function (e) {
    [].forEach.call(document.querySelectorAll('.rc-more[open]'), function (d) { if (!d.contains(e.target) || e.target.closest('.rc-menu button')) d.removeAttribute('open'); });
  });

  global.ReportCards = { mountTutor: mountTutor, mountAdmin: mountAdmin, mountViewer: mountViewer, refreshAll: refreshAll, _cardHtml: cardHtml, _stampSvg: stampSvg };
})(window);
