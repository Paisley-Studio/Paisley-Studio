/* =========================================================
   CLASSROOM WORK TOOLS — Paisley Studio   (window.WorkTools)
   ---------------------------------------------------------
   Coding in ordinary classroom homework and classwork, plus the
   read-only "Preview" staff use to see work as students see it.

   The IDE is Paisley VS Code (js/tech/code-lab.js, loaded on demand).
   The Studio Desk turns it on per piece of work under Tools:

     assignments/{aid}.tools.ide = { enabled, codeFiles, codeActive }   (codeFiles = starter code, optional)
     lessons/{lid}.tools.ide     = same, for classwork
     ….tools.board               = an iBoard task: see js/iboard/iboard-task.js

   ICT, Computing and Computer Science subjects (any id or name that
   reads that way, so a subject the Studio Desk creates later is caught
   too) get the IDE switched on by default for new work.

   Students: the code autosaves to codeDrafts/{uid}_{itemId} while they
   work and is handed in on the submission itself
   (codeFiles, codeFolders, codeActive, codeAt; see firestore.rules).
   Staff: "Code" opens and runs it; Grade turns it into a PDF for the
   ink grader (InkGrader.open({ source })).

     WorkTools.isIct(subjectId, subjectName)
     WorkTools.ideOf(item) -> the ide tool or null
     WorkTools.hasCode(sub)
     WorkTools.toolsField(host, { tools, subjectId, subjectName, isNew }) -> { value() }
     WorkTools.mountStudentIde(host, { item, sub, uid, cid, kind, readOnly }) -> { payload(), hasCode(), destroy() }
     WorkTools.openCodeView({ sub, item, studentName, onMark })
     WorkTools.inkSource(sub, item, studentName) -> Promise<{ bytes, type, name } | null>
     WorkTools.previewItem(item, { kind })
========================================================= */
(function (global) {
  'use strict';

  var PDFLIB_URL = 'https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js';
  var CODELAB_URL = (function () {
    try { return new URL('../tech/code-lab.js?v=tech23', document.currentScript.src).href; } catch (e) { return '/js/tech/code-lab.js?v=tech23'; }
  })();
  var MAX_CODE_BYTES = 700 * 1024;      /* a submission doc must stay well under Firestore's 1 MB */
  var ICT_RE = /(^|[^a-z])(ict|computing|computer\s*science|computer\s*studies|information\s*(and\s*)?communications?\s*technology|coding|programming)([^a-z]|$)/i;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function U() { return global.ClassroomUI && global.ClassroomUI.util; }
  function okUrl(u) { return /^https?:\/\//i.test(String(u || '')) ? String(u) : ''; }
  function FV() { return firebase.firestore.FieldValue; }
  function toDate(t) { var u = U(); return u ? u.toDate(t) : (t && t.toDate ? t.toDate() : null); }
  function fmtDateTime(t) { var u = U(); return u ? u.fmtDateTime(t) : String(t || ''); }

  function loadScript(url) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = url; s.async = true;
      s.onload = resolve;
      s.onerror = function () { reject(new Error('Could not load ' + url)); };
      document.head.appendChild(s);
    });
  }
  var labP = null;
  function ensureCodeLab() {
    if (global.CodeLab) return Promise.resolve(global.CodeLab);
    if (!labP) labP = loadScript(CODELAB_URL).then(function () {
      if (!global.CodeLab) throw new Error('Paisley VS Code did not load.');
      return global.CodeLab;
    }).catch(function (e) { labP = null; throw e; });
    return labP;
  }
  var pdfP = null;
  function ensurePdfLib() {
    if (global.PDFLib) return Promise.resolve(global.PDFLib);
    if (!pdfP) pdfP = loadScript(PDFLIB_URL).then(function () { return global.PDFLib; }).catch(function (e) { pdfP = null; throw e; });
    return pdfP;
  }

  /* ---------------- detection ---------------- */
  function isIct(subjectId, subjectName) {
    var id = String(subjectId || '').replace(/[-_]+/g, ' ');
    var label = '';
    try { if (subjectId && typeof lmzSubjectLabel === 'function') label = lmzSubjectLabel(subjectId); } catch (e) { }
    return [id, String(subjectName || ''), label].some(function (s) { return s && ICT_RE.test(s); });
  }
  function ideOf(it) { var t = it && it.tools && it.tools.ide; return t && t.enabled ? t : null; }
  function cleanFiles(list) {
    return (Array.isArray(list) ? list : []).filter(function (f) { return f && f.name; }).slice(0, 60).map(function (f) {
      return { name: String(f.name), lang: f.lang || '', content: String(f.content || '') };
    });
  }
  /* ---------- Paisley iBoard in homework and classwork ----------
     The board's scripts load when they are first needed, in this order. The admin and tutor pages already have them. */
  var BOARD_V = '9', BOARD = [['IBoardMaths', 'maths'], ['IBoardScience', 'science'], ['IBoardFormulas', 'chem', 'physics', 'bio', 'formulas'], ['IBoardSheet', 'sheet'], ['IBoardWords', 'words'], ['IBoardCore', 'core'], ['IBoardDraw', 'draw'], ['IBoardCheck', 'check'], ['IBoardPage', 'page'], ['IBoardTask', 'task']];
  var boardP = null, HERE = (function () { try { return new URL('../iboard/', document.currentScript.src).href; } catch (e) { return '/js/iboard/'; } })();
  function ensureBoard() {
    if (!boardP) boardP = BOARD.reduce(function (p, b) {
      return p.then(function () { if (global[b[0]]) return; return b.slice(1).reduce(function (q, f) { return q.then(function () { return loadScript(HERE + 'iboard-' + f + '.js?v=' + BOARD_V); }); }, Promise.resolve()); });
    }, Promise.resolve()).then(function () { return global.IBoardTask; }).catch(function (e) { boardP = null; throw new Error('The iBoard did not load. Check your connection and try again.'); });
    return boardP;
  }
  function boardOf(it) { var t = it && it.tools && it.tools.board; return t && t.enabled && Array.isArray(t.pages) && t.pages.length ? t : null; }
  function hasBoard(sub) { return !!sub && typeof sub.board === 'string' && sub.board.length > 2; }
  /* The right answers. Only staff can read them; a student has them only when the task lets students check themselves. */
  function boardKey(t) { return t && t.kid ? db.collection('boardKeys').doc(t.kid).get().then(function (d) { return d.exists ? d.data().key || {} : t.key || {}; }) : Promise.resolve((t && t.key) || {}); }
  function toolName(it) { return [boardOf(it) ? '<i class="fas fa-chalkboard"></i> Paisley iBoard' : '', ideOf(it) ? '<i class="fas fa-code"></i> Paisley VS Code' : ''].filter(Boolean).join(' &middot; '); }
  function hasCode(sub) { return !!sub && Array.isArray(sub.codeFiles) && sub.codeFiles.some(function (f) { return f && String(f.content || '').trim(); }); }
  function codeBytes(files) { try { return new Blob([JSON.stringify(files || [])]).size; } catch (e) { return JSON.stringify(files || []).length; } }

  var styled = false;
  function injectStyle() {
    if (styled) return; styled = true;
    var st = document.createElement('style');
    st.textContent = [
      '.wt-tools{border:1.5px solid var(--line,rgba(38,51,49,.12));border-radius:14px;padding:.75rem .85rem;background:var(--surface,#fff)}',
      '.wt-tools-head{display:flex;align-items:center;gap:.5rem;flex-wrap:wrap;margin-bottom:.55rem}',
      '.wt-tools-head label{margin:0!important}',
      '.wt-ict{display:inline-flex;align-items:center;gap:.3rem;font-size:.68rem;font-weight:800;color:#1d6b61;background:rgba(85,191,179,.16);border-radius:99px;padding:.15rem .6rem}',
      '.wt-tool{display:flex!important;gap:.7rem;align-items:flex-start;padding:.65rem .75rem;border:1.5px solid var(--line,rgba(38,51,49,.12));border-radius:12px;cursor:pointer;background:var(--paper,#F1F9F7);text-transform:none!important;letter-spacing:0!important;font-weight:600!important;margin:0!important}',
      '.wt-tool:hover{border-color:var(--brand,#55BFB3)}',
      '.wt-tool.on{border-color:var(--brand-deep,#245F5A);background:rgba(85,191,179,.1)}',
      '.wt-tool input{margin-top:.25rem;width:auto!important;accent-color:var(--brand-deep,#245F5A)}',
      '.wt-tool .ic{width:34px;height:34px;border-radius:10px;background:var(--brand-deep,#245F5A);color:#F5C842;display:grid;place-items:center;flex:none}',
      '.wt-tool .tx b{display:block;font-size:.88rem;color:var(--brand-deep,#245F5A)}',
      '.wt-tool .tx small{display:block;font-size:.76rem;color:var(--muted,#5A6E6A);line-height:1.45;margin-top:.1rem}',
      '.wt-starter{margin-top:.6rem;padding:.6rem .75rem;border-radius:12px;border:1px dashed var(--line,rgba(38,51,49,.25));display:flex;gap:.6rem;align-items:center;flex-wrap:wrap}',
      '.wt-starter[hidden]{display:none}',
      '.wt-starter .sum{flex:1;min-width:200px;font-size:.8rem;color:var(--ink,#263331)}',
      '.wt-starter .sum i{color:var(--brand-deep,#245F5A);margin-right:.3rem}',
      '.wt-tool+.wt-tool,.wt-starter+.wt-tool{margin-top:.6rem!important}',
      '.wt-bd{border:1px solid var(--line,rgba(38,51,49,.12));border-radius:12px;overflow:hidden;background:var(--surface,#fff);margin:.3rem 0}',
      '.wt-bd canvas{display:block;width:100%;height:auto;cursor:pointer;background:#fff}',
      '.wt-bd .row{display:flex;gap:.6rem;align-items:center;flex-wrap:wrap;padding:.65rem .8rem;border-top:1px solid var(--line,rgba(38,51,49,.12))}',
      '.wt-bd .row span{flex:1;min-width:160px;font-size:.82rem;font-weight:700;color:var(--ink,#263331)}',
      '.wt-bd .row small{display:block;font-weight:600;color:var(--muted,#5A6E6A);margin-top:.1rem}',
      '.wt-ide{margin:.4rem 0 .2rem}',
      '.wt-ide .cl-shell{min-height:420px}',
      '.wt-ide-note{display:flex;gap:.5rem;align-items:flex-start;font-size:.78rem;color:var(--muted,#5A6E6A);margin:.4rem 0 .2rem;line-height:1.45}',
      '.wt-ide-note i{color:var(--brand-deep,#245F5A);margin-top:.15rem}',
      '.wt-banner{display:flex;gap:.6rem;align-items:flex-start;padding:.7rem .85rem;border-radius:12px;background:#EEF3FF;border:1px solid #C9D6F7;color:#243b73;font-size:.82rem;line-height:1.45;margin-bottom:.9rem}',
      '.wt-banner i{margin-top:.15rem}',
      '.wt-meta{display:flex;gap:.4rem;flex-wrap:wrap;margin-bottom:.7rem}',
      '.wt-meta span{display:inline-flex;align-items:center;gap:.3rem;font-size:.72rem;font-weight:800;padding:.2rem .6rem;border-radius:99px;background:var(--sage,#E5F2EF);color:var(--brand-deep,#245F5A)}',
      '.wt-h{font-size:.72rem;font-weight:800;text-transform:uppercase;letter-spacing:.05em;color:var(--brand-deep,#245F5A);margin:1rem 0 .45rem}',
      '.wt-instr{white-space:pre-wrap;line-height:1.6;font-size:.9rem;background:var(--paper,#F1F9F7);border:1px solid var(--line,rgba(38,51,49,.1));border-radius:12px;padding:.8rem .9rem}',
      '.wt-res{border:1px solid var(--line,rgba(38,51,49,.12));border-radius:12px;padding:.55rem .7rem;margin-bottom:.45rem;background:var(--surface,#fff)}',
      '.wt-res-row{display:flex;align-items:center;gap:.55rem;flex-wrap:wrap}',
      '.wt-res-row .nm{flex:1;min-width:140px;font-weight:700;font-size:.86rem;word-break:break-word}',
      '.wt-res-row .nm small{display:block;font-weight:600;color:var(--muted,#5A6E6A);font-size:.72rem}',
      '.wt-res-row > i{color:var(--brand-deep,#245F5A);width:18px;text-align:center}',
      '.wt-view{margin-top:.55rem}',
      '.wt-view iframe{width:100%;height:70vh;border:1px solid var(--line,rgba(38,51,49,.12));border-radius:10px;background:#fff}',
      '.wt-view img{max-width:100%;border-radius:10px;border:1px solid var(--line,rgba(38,51,49,.12))}',
      '.wt-view video,.wt-view audio{width:100%;border-radius:10px}',
      '.wt-hand{display:flex;gap:.5rem;flex-wrap:wrap}',
      '.wt-hand span{display:inline-flex;align-items:center;gap:.35rem;font-size:.78rem;font-weight:700;padding:.35rem .7rem;border-radius:10px;background:var(--paper,#F1F9F7);border:1px solid var(--line,rgba(38,51,49,.12))}'
    ].join('\n');
    document.head.appendChild(st);
  }

  /* ---------------------------------------------------------
     Admin: the Tools field in the homework / classwork forms
     --------------------------------------------------------- */
  function toolsField(host, o) {
    injectStyle();
    o = o || {};
    var ict = isIct(o.subjectId, o.subjectName);
    var cur = (o.tools && o.tools.ide) || null;
    var enabled = cur ? !!cur.enabled : (o.isNew !== false && ict);
    var starter = cur && Array.isArray(cur.codeFiles) ? { codeFiles: cleanFiles(cur.codeFiles), codeActive: cur.codeActive || '' } : { codeFiles: [], codeActive: '' };
    var board = (o.tools && o.tools.board) || null, boardOn = !!(board && board.enabled), CARD = '<label class="wt-tool' + (boardOn ? ' on' : '') + '"><input type="checkbox" data-wt="board"' + (boardOn ? ' checked' : '') + '>' +
          '<span class="ic"><i class="fas fa-chalkboard"></i></span>' +
          '<span class="tx"><b>Paisley iBoard</b><small>Make the work on the iBoard: diagrams to label, circuits to build, shapes to draw, working to show. Students do it on their own board and hand it in, already checked.</small></span></label>' +
        '<div class="wt-starter" data-wt="bpanel"' + (boardOn ? '' : ' hidden') + '><div class="sum" data-wt="bsum"></div>' +
          '<button type="button" class="cr-btn sm primary" data-wt="bmake"><i class="fas fa-chalkboard"></i> <span>Open the iBoard</span></button>' +
          '<button type="button" class="cr-btn sm" data-wt="btry"><i class="fas fa-user-graduate"></i> Try it as a student</button></div>';
    host.innerHTML =
      '<div class="wt-tools">' +
        '<div class="wt-tools-head"><label>Tools</label>' +
          (ict ? '<span class="wt-ict"><i class="fas fa-microchip"></i> ' + esc(o.subjectName || 'ICT') + ' subject: Paisley VS Code is suggested</span>' : '') +
        '</div>' +
        CARD +
        '<label class="wt-tool' + (enabled ? ' on' : '') + '"><input type="checkbox" data-wt="ide"' + (enabled ? ' checked' : '') + '>' +
          '<span class="ic"><i class="fas fa-code"></i></span>' +
          '<span class="tx"><b>Paisley VS Code (IDE)</b><small>Students write HTML, CSS and JavaScript, run it and hand in their code. Tutors and the Studio Desk can open it, run it and mark it.</small></span></label>' +
        '<div class="wt-starter" data-wt="cpanel"' + (enabled ? '' : ' hidden') + '>' +
          '<div class="sum" data-wt="sum"></div>' +
          '<button type="button" class="cr-btn sm primary" data-wt="edit"><i class="fas fa-pen-to-square"></i> <span>Write starter code</span></button>' +
          '<button type="button" class="cr-btn sm" data-wt="clear"><i class="fas fa-eraser"></i> Remove</button>' +
        '</div>' +
      '</div>';
    var box = host.querySelector('[data-wt="ide"]'), card = box.closest('.wt-tool'), panel = host.querySelector('[data-wt="cpanel"]');
    var bbox = host.querySelector('[data-wt="board"]'), bpanel = host.querySelector('[data-wt="bpanel"]');
    function bpaint() {
      var P = board && Array.isArray(board.pages) ? board.pages : [], n = P.reduce(function (t, p) { return t + (p.asks || []).length; }, 0);
      host.querySelector('[data-wt="bsum"]').innerHTML = P.length ? '<i class="fas fa-circle-check"></i> <b>' + P.length + ' page' + (P.length === 1 ? '' : 's') + ', ' + n + ' question' + (n === 1 ? '' : 's') + ', ' + (board.marks || 0) + ' mark' + (board.marks === 1 ? '' : 's') + '</b>. ' + (board.check ? 'Students can check their work before handing in.' : 'Students are not told what is right until it is marked.') : '<i class="fas fa-circle-plus"></i> Nothing made yet. Open the iBoard, draw or choose a ready-made one, then press Use this board.';
      host.querySelector('[data-wt="bmake"] span').textContent = P.length ? 'Edit the board' : 'Open the iBoard';
      host.querySelector('[data-wt="btry"]').style.display = P.length ? '' : 'none';
    }
    function openMaker(b) {
      if (b) b.disabled = true;
      ensureBoard().then(function (T) { return T.make({ title: titleNow() || 'Board for students', subjectId: o.subjectId, value: board }); })
        .then(function (v) { if (v) { board = v; bpaint(); } }).catch(function (e) { console.error('board maker:', e); global.PaisleyUI ? global.PaisleyUI.toast(e.message || String(e), 'error') : alert(e.message || e); }).then(function () { if (b) b.disabled = false; });
    }
    function titleNow() { var f = host.closest('.cr-modal-body') || document, t = f.querySelector('#crLTitle, #aTitle, input[type="text"]'); return (t && t.value.trim()) || o.title || ''; }
    bbox.addEventListener('change', function () { bbox.closest('.wt-tool').classList.toggle('on', bbox.checked); bpanel.hidden = !bbox.checked; if (bbox.checked && !(board && board.pages && board.pages.length)) openMaker(); });
    host.querySelector('[data-wt="bmake"]').onclick = function () { openMaker(this); };
    host.querySelector('[data-wt="btry"]').onclick = function () { ensureBoard().then(function (T) { T.work({ title: titleNow(), subjectId: o.subjectId, task: board, preview: true }); }); };
    bpaint();
    function paint() {
      var n = starter.codeFiles.filter(function (f) { return f.content.trim(); }).length;
      host.querySelector('[data-wt="sum"]').innerHTML = n
        ? '<i class="fas fa-file-code"></i> Starter code: <b>' + n + ' file' + (n === 1 ? '' : 's') + '</b> (' + esc(starter.codeFiles.map(function (f) { return f.name; }).slice(0, 4).join(', ')) + (starter.codeFiles.length > 4 ? '…' : '') + '). Students see this when they open the work.'
        : '<i class="fas fa-file-circle-plus"></i> No starter code: students begin with an empty page. Add code if you want them to start from yours.';
      host.querySelector('[data-wt="edit"] span').textContent = n ? 'Edit starter code' : 'Write starter code';
      host.querySelector('[data-wt="clear"]').style.display = n ? '' : 'none';
    }
    box.addEventListener('change', function () { card.classList.toggle('on', box.checked); panel.hidden = !box.checked; });
    host.querySelector('[data-wt="clear"]').onclick = function () { starter = { codeFiles: [], codeActive: '' }; paint(); };
    host.querySelector('[data-wt="edit"]').onclick = function () {
      editStarter(starter, o.title || 'Starter code').then(function (next) { if (next) { starter = next; paint(); } });
    };
    paint();
    return {
      value: function () {
        var v = { ide: { enabled: !!box.checked, codeFiles: starter.codeFiles, codeActive: starter.codeActive || '' } };
        if (board && board.pages) v.board = Object.assign({}, board, { enabled: !!bbox.checked });
        return v;
      }
    };
  }

  function editStarter(starter, title) {
    return new Promise(function (resolve) {
      var u = U(), lab = null, done = false;
      var m = u.openModal({ title: 'Starter code', wide: true, onClose: function () { if (lab) lab.destroy(); if (!done) resolve(null); } });
      m.body.innerHTML = '<div class="wt-ide-note"><i class="fas fa-circle-info"></i><span>Write the code students should start with. Add files with the file button, press Run to check it. Leave it empty if they should start from a blank page.</span></div><div class="wt-ide" id="wtStarterHost"><div class="cr-empty"><i class="fas fa-spinner fa-spin"></i> Opening Paisley VS Code…</div></div>';
      m.foot.innerHTML = '<span class="cr-err" id="wtErr"></span><button type="button" class="cr-btn" data-a="cancel">Cancel</button><button type="button" class="cr-btn primary" data-a="use"><i class="fas fa-check"></i> Use this code</button>';
      m.foot.querySelector('[data-a="cancel"]').onclick = function () { m.close(); };
      ensureCodeLab().then(function (CL) {
        var hostEl = m.body.querySelector('#wtStarterHost');
        if (!hostEl) return;
        lab = CL.mount(hostEl, { build: { id: 'starter', codeFiles: starter.codeFiles.length ? starter.codeFiles : null, codeActive: starter.codeActive }, canEdit: true, title: title, onSave: function () { return Promise.resolve(); } });
      }).catch(function (e) { m.body.querySelector('#wtStarterHost').innerHTML = '<div class="cr-empty">' + esc(e.message || e) + '</div>'; });
      m.foot.querySelector('[data-a="use"]').onclick = function () {
        if (!lab) { m.close(); return; }
        Promise.resolve(lab.flush()).catch(function () { }).then(function () {
          var st = lab.state(), files = cleanFiles(st.codeFiles);
          if (codeBytes(files) > MAX_CODE_BYTES / 2) { m.foot.querySelector('#wtErr').textContent = 'The starter code is too large. Keep it under 350 KB.'; return; }
          done = true;
          resolve({ codeFiles: files, codeActive: st.codeActive || '' });
          m.close(true);
        });
      };
    });
  }

  /* ---------------------------------------------------------
     Students: the IDE inside "Hand in my work"
     --------------------------------------------------------- */
  function mountStudentIde(host, o) {
    injectStyle();
    var tool = ideOf(o.item) || {};
    var draftRef = o.uid && o.item && o.item.id ? db.collection('codeDrafts').doc(o.uid + '_' + o.item.id) : null;
    var lab = null, dead = false, latest = null;
    host.innerHTML = '<div class="wt-ide"><div class="cr-empty"><i class="fas fa-spinner fa-spin"></i> Opening Paisley VS Code…</div></div>';
    var slot = host.querySelector('.wt-ide');
    var subAt = o.sub ? ((toDate(o.sub.codeAt || o.sub.updatedAt || o.sub.submittedAt) || { getTime: function () { return 0; } }).getTime()) : 0;

    var seedP = o.readOnly || !draftRef ? Promise.resolve(null) : draftRef.get().then(function (d) { return d.exists ? d.data() : null; }).catch(function () { return null; });
    var ready = Promise.all([seedP, ensureCodeLab()]).then(function (res) {
      if (dead) return;
      var draft = res[0], CL = res[1], seed;
      var draftAt = draft ? ((toDate(draft.codeAt) || { getTime: function () { return 0; } }).getTime()) : 0;
      if (o.readOnly) seed = o.sub;
      else if (draft && hasCode(draft) && (!hasCode(o.sub) || draftAt > subAt)) seed = draft;
      else if (hasCode(o.sub)) seed = o.sub;
      else seed = { codeFiles: tool.codeFiles && tool.codeFiles.length ? tool.codeFiles : null, codeActive: tool.codeActive || '' };
      latest = { codeFiles: cleanFiles(seed && seed.codeFiles), codeFolders: (seed && seed.codeFolders) || [], codeActive: (seed && seed.codeActive) || '' };
      slot.innerHTML = '';
      lab = CL.mount(slot, {
        build: { id: 'cw_' + (o.item && o.item.id), codeFiles: latest.codeFiles.length ? latest.codeFiles : null, codeFolders: latest.codeFolders, codeActive: latest.codeActive },
        canEdit: !o.readOnly, title: (o.item && o.item.title) || 'My code',
        onSave: function (p) {
          latest = { codeFiles: cleanFiles(p.codeFiles), codeFolders: (p.codeFolders || []).slice(0, 60), codeActive: p.codeActive || '' };
          if (!draftRef || o.readOnly) return Promise.resolve();
          if (codeBytes(latest.codeFiles) > MAX_CODE_BYTES) return Promise.reject(new Error('your code is over 700 KB'));
          return draftRef.set({
            studentId: o.uid, itemId: o.item.id, cid: o.cid || '', kind: o.kind || '',
            codeFiles: latest.codeFiles, codeFolders: latest.codeFolders, codeActive: latest.codeActive,
            codeAt: FV().serverTimestamp()
          });
        }
      });
    }).catch(function (e) {
      if (!dead) slot.innerHTML = '<div class="cr-empty"><i class="fas fa-triangle-exclamation"></i> ' + esc(e.message || e) + '</div>';
    });

    return {
      ready: ready,
      payload: function () {
        return ready.then(function () {
          if (!lab) return latest;
          return Promise.resolve(lab.flush()).catch(function () { }).then(function () {
            var st = lab.state();
            return { codeFiles: cleanFiles(st.codeFiles), codeFolders: (st.codeFolders || []).slice(0, 60), codeActive: st.codeActive || '' };
          });
        });
      },
      clearDraft: function () { if (draftRef) return draftRef.delete().catch(function () { }); return Promise.resolve(); },
      destroy: function () { dead = true; if (lab) { try { lab.destroy(); } catch (e) { } lab = null; } }
    };
  }
  /* ---------------------------------------------------------
     Students: the iBoard inside "Hand in my work"
     Saved on this device at once and to boardDrafts/{uid}_{itemId} a moment later, so another device can carry on.
     --------------------------------------------------------- */
  function mountStudentBoard(host, o) {
    injectStyle();
    var t = boardOf(o.item), KEY = 'paisley-board:' + o.uid + ':' + (o.item && o.item.id), ref = o.uid && o.item && !o.readOnly ? db.collection('boardDrafts').doc(o.uid + '_' + o.item.id) : null, latest = '', dead = false, view = null;
    function ms(v) { var d = toDate(v); return d ? d.getTime() : 0; }
    host.innerHTML = '<div class="wt-bd"><div class="cr-empty"><i class="fas fa-spinner fa-spin"></i> Opening your iBoard…</div></div>';
    var ready = Promise.all([ensureBoard(), ref ? ref.get().catch(function () { return null; }) : null]).then(function (r) {
      var T = r[0], best = o.sub && hasBoard(o.sub) ? { v: o.sub.board, at: ms(o.sub.boardAt || o.sub.updatedAt) } : { v: '', at: 0 }, d = r[1] && r[1].exists ? r[1].data() : null;
      if (d && ms(d.at) > best.at) best = { v: d.board, at: ms(d.at) };
      if (!o.readOnly) try { var l = JSON.parse(localStorage.getItem(KEY) || 'null'); if (l && l.at > best.at) best = l; } catch (e) { /* storage blocked */ }
      latest = best.v || ''; if (!dead) paint(T); return T;
    }).catch(function (e) { host.innerHTML = '<div class="cr-note">' + esc(e.message || e) + '</div>'; });
    function paint(T) {
      var on = T.started(T.readWork(latest)), box = host.querySelector('.wt-bd'), n = t.pages.length; if (!box) return;
      box.innerHTML = '<div class="row"><span>' + (o.readOnly ? 'Your board, as you handed it in' : on ? 'Your board is saved. Carry on whenever you like.' : 'Do this work on your iBoard') + '<small>' + n + ' page' + (n === 1 ? '' : 's') + (t.marks ? ' · ' + t.marks + ' mark' + (t.marks === 1 ? '' : 's') : '') + (o.readOnly ? '' : t.check ? ' · you can check your work before you hand it in' : '') + '</small></span><button type="button" class="cr-btn primary" data-b="open"><i class="fas fa-chalkboard"></i> ' + (o.readOnly ? 'Look at it' : on ? 'Carry on' : 'Open my iBoard') + '</button></div>';
      var c = T.picture(t, latest, 0, 1000); c.setAttribute('role', 'img'); c.setAttribute('aria-label', 'The first page of the board'); box.insertBefore(c, box.firstChild);
      c.onclick = box.querySelector('[data-b="open"]').onclick = function () { open(T); };
    }
    function hold(v) { latest = v; try { localStorage.setItem(KEY, JSON.stringify({ v: v, at: Date.now() })); } catch (e) { /* storage full: the server copy still saves */ } }
    function save(v) { return ref.set({ studentId: o.uid, itemId: o.item.id, cid: o.cid || '', kind: o.kind || '', board: v, at: FV().serverTimestamp() }); }
    function open(T) {
      var set = { title: (o.item && o.item.title) || 'iBoard', subjectId: o.item && o.item.subjectId, task: t, board: latest };
      if (o.readOnly) { view = T.look(set); return; }
      view = T.work(Object.assign(set, { hold: hold, save: save, closed: function (v) { view = null; if (v) latest = v; if (!dead) paint(T); }, hand: function (v) { latest = v; if (o.onHand) o.onHand(); } }));
    }
    return {
      ready: ready,
      payload: function () { return ready.then(function (T) { return T && T.started(T.readWork(latest)) ? latest : null; }); },
      clearDraft: function () { try { localStorage.removeItem(KEY); } catch (e) { /* storage blocked */ } return ref ? ref.delete().catch(function () { }) : Promise.resolve(); },
      destroy: function () { dead = true; if (view) { var v = view; view = null; v.close(true); } }
    };
  }
  /* Staff: the student's board with every answer checked against the key. */
  function openBoardView(o) {
    var t = boardOf(o.item) || (o.item && o.item.tools && o.item.tools.board) || { pages: [] };
    return Promise.all([ensureBoard(), boardKey(t)]).then(function (r) {
      return r[0].look({ title: (o.item && o.item.title) || 'iBoard', who: o.studentName || '', subjectId: o.item && o.item.subjectId, task: t, board: o.sub.board, key: r[1], onMark: o.onMark });
    }).catch(function (e) { console.error('board view:', e); global.PaisleyUI ? global.PaisleyUI.toast('This board could not be opened. ' + (e.message || ''), 'error') : alert(e.message || e); });
  }
  /* The board as a PDF for the ink grader: a page for each board page, then a sheet of what was checked. It goes back
     to the student with the marks on it, so it never shows the right answers. */
  async function boardPdf(sub, item, who) {
    var t = (item && item.tools && item.tools.board) || { pages: [] }, r = await Promise.all([ensureBoard(), ensurePdfLib(), boardKey(t)]), T = r[0], L = r[1], task = T.open(t), work = T.readWork(sub.board), res = global.IBoardCheck.mark(task, work.pages, work.say, r[2]), no = T.numbers(task);
    try { await document.fonts.load('700 20px Quicksand'); } catch (e) { /* the default font */ }
    var doc = await L.PDFDocument.create(), sans = await doc.embedFont(L.StandardFonts.Helvetica), bold = await doc.embedFont(L.StandardFonts.HelveticaBold), W = 960, H = 540, n = Math.max(task.pages.length, work.pages.length, 1);
    for (var i = 0; i < n; i++) { var img = await doc.embedJpg(T.picture(t, sub.board, i, 1600, res).toDataURL('image/jpeg', 0.9)); doc.addPage([W, H]).drawImage(img, { x: 0, y: 0, width: W, height: H }); }
    var ink = L.rgb(0.15, 0.2, 0.19), deep = L.rgb(0.14, 0.37, 0.35), grey = L.rgb(0.42, 0.47, 0.46), tone = { right: L.rgb(0.11, 0.55, 0.34), near: L.rgb(0.6, 0.38, 0), part: L.rgb(0.6, 0.38, 0), wrong: L.rgb(0.72, 0.21, 0.16) }, WORD = { right: 'Right', near: 'Right, check the spelling or units', part: 'Part right', wrong: 'Not right', empty: 'Not done', yours: 'For your tutor to mark' }, page, y;
    function add(text, size, font, colour, x) {
      var width = W - 48 - x, line = ''; function put(l) { if (y < 40) { page = doc.addPage([W, H]); y = H - 44; } page.drawText(l, { x: x, y: y, size: size, font: font, color: colour }); y -= size * 1.45; }
      winAnsi(text).split('\n').forEach(function (para) { line = ''; para.split(/\s+/).forEach(function (w) { var k = line ? line + ' ' + w : w; if (font.widthOfTextAtSize(k, size) > width && line) { put(line); line = w; } else line = k; }); put(line); });
    }
    page = doc.addPage([W, H]); y = H - 48;
    add((item && item.title) || 'iBoard', 18, bold, deep, 48); add([who, 'What was checked'].filter(Boolean).join('  |  '), 11, sans, grey, 48); y -= 6;
    var asks = {}; task.pages.forEach(function (p) { p.asks.forEach(function (q) { asks[q.id] = q; }); });
    res.asks.forEach(function (k) {
      var q = asks[k.id]; add(no[k.id] + '.  ' + (q.t === 'label' ? 'Label: ' + (k.said || '-') : T.said(q)), 11.5, bold, ink, 48);
      if (q.t !== 'label' && k.said) add(k.said, 11.5, sans, ink, 72);
      k.list.forEach(function (l) { add((l.ok ? '+  ' : '-  ') + l.text, 10.5, sans, l.ok ? tone.right : grey, 72); });
      add(WORD[k.state] + (k.state === 'yours' ? ' (' + k.marks + ')' : '  ' + k.got + '/' + k.marks), 10.5, bold, tone[k.state] || grey, 72); y -= 3;
    });
    if (String(sub.textAnswer || '').trim()) { add('Typed answer', 11.5, bold, deep, 48); add(sub.textAnswer, 11.5, sans, ink, 48); }
    if (okUrl(sub.fileUrl)) add('They also handed in a file: ' + (sub.fileName || 'upload') + '. Open it from the list of students.', 10.5, sans, grey, 48);
    if (hasCode(sub)) { var c = await L.PDFDocument.load(await codePdf({ title: (item && item.title) || 'Code', who: who, files: sub.codeFiles })); (await doc.copyPages(c, c.getPageIndices())).forEach(function (p) { doc.addPage(p); }); }
    return { bytes: await doc.save(), type: 'application/pdf', name: 'iboard.pdf', suggest: { got: res.got, of: res.of, all: !res.yours } };
  }
  /* Only the part of the page that was drawn on, with a little space around it. */
  function trimmed(c) {
    var w = c.width, h = c.height, d = c.getContext('2d').getImageData(0, 0, w, h).data, a = w, b = h, e = 0, f = 0, x, y, i;
    for (y = 0; y < h; y += 2) for (x = 0; x < w; x += 2) { i = (y * w + x) * 4; if (d[i] < 245 || d[i + 1] < 245 || d[i + 2] < 245) { if (x < a) a = x; if (x > e) e = x; if (y < b) b = y; if (y > f) f = y; } }
    if (e <= a) return c; a = Math.max(0, a - 30); b = Math.max(0, b - 30); e = Math.min(w, e + 30); f = Math.min(h, f + 30);
    var o = document.createElement('canvas'), g; o.width = e - a; o.height = f - b; g = o.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, o.width, o.height); g.drawImage(c, -a, -b); return o;
  }
  /* A drawing made on the iBoard, for a quiz question or an exam paper: a File, or null when nothing was drawn. */
  function drawFile(o) {
    return ensureBoard().then(function (T) { return T.figure({ title: o.title, sub: o.sub, subjectId: o.subjectId, use: o.pdf ? 'Make the paper' : 'Use this picture' }); }).then(async function (pages) {
      if (!pages) return null; var shots = pages.map(function (p) { return global.IBoardPage.picture(p.ink, p.paper, 1600); });
      if (!o.pdf) return new Promise(function (ok) { trimmed(shots[0]).toBlob(function (b) { ok(new File([b], 'iboard-drawing.png', { type: 'image/png' })); }, 'image/png'); });
      var L = await ensurePdfLib(), doc = await L.PDFDocument.create();
      for (var i = 0; i < shots.length; i++) { var img = await doc.embedPng(shots[i].toDataURL('image/png')); doc.addPage([960, 540]).drawImage(img, { x: 0, y: 0, width: 960, height: 540 }); }
      return new File([await doc.save()], (String(o.title || '').replace(/[^\w -]+/g, '').trim() || 'iBoard paper') + '.pdf', { type: 'application/pdf' });
    });
  }
  function checkCodeSize(p) {
    if (codeBytes(p && p.codeFiles) > MAX_CODE_BYTES) throw new Error('Your code is larger than 700 KB. Split big files or remove pasted pictures and try again.');
  }

  /* ---------------------------------------------------------
     Staff: open, run and mark a student's code
     --------------------------------------------------------- */
  function openCodeView(o) {
    injectStyle();
    var sub = o.sub || {}, lab = null;
    var m = U().openModal({ title: (o.studentName ? o.studentName + ' · ' : '') + ((o.item && o.item.title) || 'Code'), wide: true, onClose: function () { if (lab) lab.destroy(); } });
    var when = sub.submittedAt || sub.updatedAt;
    m.body.innerHTML =
      '<div class="wt-ide-note"><i class="fas fa-code"></i><span>' + (when ? 'Handed in ' + esc(fmtDateTime(when)) + '. ' : '') + 'Press <b>Run</b> to see it working. This is read-only: nothing you do here changes the student’s work.</span></div>' +
      (sub.textAnswer ? '<div class="wt-h">Their written answer</div><div class="wt-instr">' + esc(sub.textAnswer) + '</div>' : '') +
      (okUrl(sub.fileUrl) ? '<div style="margin:.6rem 0"><a class="cr-btn sm" href="' + esc(sub.fileUrl) + '" target="_blank" rel="noopener noreferrer"><i class="fas fa-paperclip"></i> ' + esc(sub.fileName || 'Their upload') + '</a></div>' : '') +
      '<div class="wt-h">Their code</div><div class="wt-ide" id="wtViewHost"><div class="cr-empty"><i class="fas fa-spinner fa-spin"></i> Opening Paisley VS Code…</div></div>';
    m.foot.innerHTML = '<button type="button" class="cr-btn" data-a="x">Close</button>' + (o.onMark ? '<button type="button" class="cr-btn primary" data-a="mark"><i class="fas fa-pen-nib"></i> Mark it</button>' : '');
    m.foot.querySelector('[data-a="x"]').onclick = function () { m.close(); };
    var mk = m.foot.querySelector('[data-a="mark"]');
    if (mk) mk.onclick = function () { m.close(); o.onMark(); };
    ensureCodeLab().then(function (CL) {
      var h = m.body.querySelector('#wtViewHost'); if (!h) return;
      lab = CL.mount(h, { build: { id: 'view_' + (o.item && o.item.id) + '_' + (sub.studentId || ''), codeFiles: cleanFiles(sub.codeFiles), codeFolders: sub.codeFolders || [], codeActive: sub.codeActive || '' }, canEdit: false, title: o.studentName || 'Code' });
    }).catch(function (e) { var h = m.body.querySelector('#wtViewHost'); if (h) h.innerHTML = '<div class="cr-empty">' + esc(e.message || e) + '</div>'; });
  }

  /* The code (and any typed answer) as a PDF the ink grader can mark. */
  function winAnsi(s) {
    return String(s || '').replace(/[‘’‛]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-')
      .replace(/…/g, '...').replace(/\t/g, '  ').replace(/\r/g, '').replace(/[^\x20-\x7E\xA0-\xFF\n]/g, '?');
  }
  async function codePdf(o) {
    var L = await ensurePdfLib();
    var doc = await L.PDFDocument.create();
    var sans = await doc.embedFont(L.StandardFonts.Helvetica), bold = await doc.embedFont(L.StandardFonts.HelveticaBold), mono = await doc.embedFont(L.StandardFonts.Courier);
    var W = 595, H = 842, M = 44, ink = L.rgb(0.15, 0.2, 0.19), deep = L.rgb(0.14, 0.37, 0.35), grey = L.rgb(0.42, 0.47, 0.46), sage = L.rgb(0.9, 0.95, 0.94);
    var page, y;
    function newPage() { page = doc.addPage([W, H]); y = H - M; }
    function need(h) { if (y - h < M + 14) newPage(); }
    function wrap(text, font, size, width) {
      var out = [];
      String(text).split('\n').forEach(function (para) {
        var line = '';
        para.split(/\s+/).forEach(function (w) {
          var t = line ? line + ' ' + w : w;
          if (font.widthOfTextAtSize(t, size) > width && line) { out.push(line); line = w; } else line = t;
        });
        out.push(line);
      });
      return out;
    }
    newPage();
    page.drawText(winAnsi(o.title || 'Code').slice(0, 80), { x: M, y: y, size: 16, font: bold, color: deep }); y -= 20;
    page.drawText(winAnsi([o.who, o.subtitle].filter(Boolean).join('  |  ')).slice(0, 110), { x: M, y: y, size: 9.5, font: sans, color: grey }); y -= 22;
    if (String(o.text || '').trim()) {
      need(30); page.drawText('Written answer', { x: M, y: y, size: 11, font: bold, color: deep }); y -= 16;
      wrap(winAnsi(o.text), sans, 10.5, W - 2 * M).forEach(function (ln) { need(14); page.drawText(ln, { x: M, y: y, size: 10.5, font: sans, color: ink }); y -= 14; });
      y -= 10;
    }
    var size = 8.6, lh = 11.2, gutter = 30, per = Math.floor((W - 2 * M - gutter) / (size * 0.6));
    var files = (o.files || []).filter(function (f) { return String(f.content || '').trim(); });
    files.forEach(function (f) {
      need(40); y -= 4;
      page.drawRectangle({ x: M, y: y - 5, width: W - 2 * M, height: 18, color: sage });
      page.drawText(winAnsi(f.name).slice(0, 90), { x: M + 6, y: y, size: 10, font: bold, color: deep });
      y -= 22;
      winAnsi(f.content).split('\n').forEach(function (line, i) {
        var chunks = []; for (var p = 0; p === 0 || p < line.length; p += per) chunks.push(line.slice(p, p + per));
        chunks.forEach(function (c, k) {
          need(lh);
          if (k === 0) { var n = String(i + 1), nw = mono.widthOfTextAtSize(n, 7.5); page.drawText(n, { x: M + gutter - 8 - nw, y: y, size: 7.5, font: mono, color: grey }); }
          else page.drawText('>', { x: M + gutter - 12, y: y, size: 7.5, font: mono, color: grey });
          page.drawText(c, { x: M + gutter, y: y, size: size, font: mono, color: ink });
          y -= lh;
        });
      });
      y -= 10;
    });
    if (!files.length) { need(14); page.drawText('(No code was handed in.)', { x: M, y: y, size: 11, font: sans, color: grey }); }
    var pages = doc.getPages();
    pages.forEach(function (p, i) { var t = 'Page ' + (i + 1) + ' of ' + pages.length; p.drawText(t, { x: W - M - sans.widthOfTextAtSize(t, 8), y: 22, size: 8, font: sans, color: grey }); });
    return doc.save();
  }
  /* For the ink grader: code with no uploaded file is marked as a PDF of the code. */
  function inkSource(sub, item, studentName) {
    if (hasBoard(sub)) return boardPdf(sub, item, studentName || (sub && sub.studentName) || '');
    if (!hasCode(sub) || okUrl(sub && sub.fileUrl)) return Promise.resolve(null);
    return codePdf({
      title: (item && item.title) || 'Code', who: studentName || (sub && sub.studentName) || '',
      subtitle: [(item && item.subjectName), (item && item.topicTitle)].filter(Boolean).join(' · '),
      text: sub.textAnswer || '', files: sub.codeFiles
    }).then(function (bytes) { return { bytes: bytes, type: 'application/pdf', name: 'code.pdf' }; });
  }

  /* ---------------------------------------------------------
     Preview: the work exactly as students see it, read-only
     --------------------------------------------------------- */
  function download(url, name, btn) {
    var label = btn ? btn.innerHTML : '';
    if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Downloading'; }
    fetch(url).then(function (r) { if (!r.ok) throw new Error(String(r.status)); return r.blob(); }).then(function (b) {
      var a = document.createElement('a');
      a.href = URL.createObjectURL(b); a.download = name || 'download';
      document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
    }).catch(function () { window.open(url, '_blank', 'noopener'); }).then(function () {
      if (btn) { btn.disabled = false; btn.innerHTML = label; }
    });
  }
  function resourcesOf(it, kind) {
    var out = [];
    var list = Array.isArray(it.attachments) ? it.attachments : [];
    if (!list.length && it.attachedPdfUrl) list = [{ name: it.attachedPdfName || 'Attached PDF', url: it.attachedPdfUrl, type: 'application/pdf' }];
    list.forEach(function (a) {
      if (!a || !okUrl(a.url)) return;
      if (a.kind === 'link') { out.push({ link: true, name: a.name || a.url, url: a.url }); return; }
      out.push({ name: a.name || 'Attachment', url: a.url, type: a.type || a.fileType || '', size: a.size || 0 });
    });
    if (kind === 'exam') {
      /* Every paper of the exam (papers[], else the single examPdf* fields), first in the list. */
      var ps = (Array.isArray(it.papers) && it.papers.length) ? it.papers : (it.examPdfUrl ? [{ name: it.examPdfName, url: it.examPdfUrl }] : []);
      ps.filter(function (p) { return p && okUrl(p.url) && !list.some(function (a) { return a && a.url === p.url; }); }).reverse()
        .forEach(function (p) { out.unshift({ name: p.name || 'Exam paper.pdf', url: p.url, type: 'application/pdf' }); });
    }
    (Array.isArray(it.links) ? it.links : []).forEach(function (l) { if (l && okUrl(l.url)) out.push({ link: true, name: l.label || l.url, url: l.url }); });
    return out;
  }
  function viewKind(r) {
    var n = String(r.name || '').toLowerCase(), t = String(r.type || '').toLowerCase();
    if (/pdf/.test(t) || /\.pdf$/.test(n)) return 'pdf';
    if (/^image\//.test(t) || /\.(jpe?g|png|gif|webp)$/.test(n)) return 'img';
    if (/^video\//.test(t) || /\.(mp4|webm|mov)$/.test(n)) return 'video';
    if (/^audio\//.test(t) || /\.(mp3|wav|m4a|ogg)$/.test(n)) return 'audio';
    return '';
  }
  function previewItem(it, o) {
    injectStyle();
    o = o || {};
    var u = U(), lab = null;
    var kind = o.kind || (it.kind === 'exam' || it.examType ? 'exam' : (it.isClasswork || it.kind === 'lesson' ? 'lesson' : 'assignment'));
    var typeLabel = kind === 'exam' ? 'Exam' : (kind === 'lesson' ? 'Classwork' : 'Homework');
    var due = kind === 'exam' ? (it.submissionDeadline || it.examDate) : it.dueAt;
    var m = u.openModal({ title: 'Preview — ' + (it.title || typeLabel), wide: true, onClose: function () { if (lab) lab.destroy(); } });
    var tool = ideOf(it), res = resourcesOf(it, kind);
    var instr = kind === 'lesson'
      ? (it.content && String(it.content).trim() ? '<div class="cr-prose">' + (global.ClassroomUI && global.ClassroomUI.sanitizeHtml ? global.ClassroomUI.sanitizeHtml(it.content) : esc(it.content)) + '</div>' : '')
      : ((it.description || it.requirements) ? '<div class="wt-instr">' + esc(it.description || it.requirements) + '</div>' : '');
    var h = '<div class="wt-banner"><i class="fas fa-eye"></i><span><b>Student view.</b> This is what your students see. It is read-only: you cannot edit it or hand anything in here. Use Download to keep a copy of any file.</span></div>' +
      '<div class="wt-meta"><span><i class="fas ' + (kind === 'exam' ? 'fa-file-pen' : (kind === 'lesson' ? 'fa-book-open' : 'fa-clipboard-check')) + '"></i> ' + typeLabel + '</span>' +
        (it.subjectName ? '<span><i class="fas fa-layer-group"></i> ' + esc(it.subjectName) + '</span>' : '') +
        (it.topicTitle ? '<span><i class="fas fa-folder"></i> ' + esc(it.topicTitle) + '</span>' : '') +
        (due ? '<span><i class="fas fa-calendar-day"></i> ' + (kind === 'exam' ? 'Submissions by ' : 'Due ') + esc(fmtDateTime(due)) + '</span>' : '<span><i class="fas fa-calendar"></i> No deadline</span>') +
        (tool ? '<span><i class="fas fa-code"></i> Paisley VS Code</span>' : '') + (boardOf(it) ? '<span><i class="fas fa-chalkboard"></i> Paisley iBoard</span>' : '') +
      '</div>' +
      '<h3 style="margin:.2rem 0 .3rem;color:var(--brand-deep,#245F5A)">' + esc(it.title || typeLabel) + '</h3>' +
      '<div class="wt-h">' + (kind === 'lesson' ? 'Lesson notes' : 'Instructions') + '</div>' + (instr || '<div class="cr-note">No instructions were written for this ' + typeLabel.toLowerCase() + '.</div>') +
      '<div class="wt-h">Files and links</div>' +
      (res.length ? res.map(function (r, i) {
        var vk = r.link ? '' : viewKind(r);
        var icon = r.link ? 'fa-link' : (vk === 'pdf' ? 'fa-file-pdf' : (vk === 'img' ? 'fa-image' : (vk === 'video' ? 'fa-film' : (vk === 'audio' ? 'fa-music' : 'fa-file'))));
        return '<div class="wt-res"><div class="wt-res-row"><i class="fas ' + icon + '"></i><span class="nm">' + esc(r.name) +
          (r.size && u.fmtSize ? '<small>' + esc(u.fmtSize(r.size)) + '</small>' : (r.link ? '<small>' + esc(r.url) + '</small>' : '')) + '</span>' +
          (vk ? '<button type="button" class="cr-btn sm" data-pv="view" data-i="' + i + '"><i class="fas fa-eye"></i> Preview</button>' : '') +
          '<a class="cr-btn sm" href="' + esc(r.url) + '" target="_blank" rel="noopener noreferrer" style="text-decoration:none"><i class="fas fa-arrow-up-right-from-square"></i> Open</a>' +
          (!r.link ? '<button type="button" class="cr-btn sm primary" data-pv="dl" data-i="' + i + '"><i class="fas fa-download"></i> Download</button>' : '') +
          '</div><div class="wt-view" data-v="' + i + '" hidden></div></div>';
      }).join('') : '<div class="cr-note">No files or links are attached.</div>') +
      (tool ? '<div class="wt-h">Paisley VS Code — what students start with</div>' +
        (tool.codeFiles && tool.codeFiles.some(function (f) { return String(f.content || '').trim(); })
          ? '<div class="wt-ide" id="wtPrevIde"><div class="cr-empty"><i class="fas fa-spinner fa-spin"></i> Opening Paisley VS Code…</div></div>'
          : '<div class="cr-note">Students start from an empty page and write their own code.</div>') : '') +
      (boardOf(it) ? '<div class="wt-h">Paisley iBoard</div><div class="wt-bd" id="wtPrevBoard"><div class="cr-empty"><i class="fas fa-spinner fa-spin"></i> Opening the board…</div></div>' : '') +
      '<div class="wt-h">What students hand in</div><div class="wt-hand">' + (boardOf(it) ? '<span><i class="fas fa-chalkboard"></i> Their iBoard</span>' : '') +
        (tool ? '<span><i class="fas fa-code"></i> Their code</span>' : '') +
        '<span><i class="fas fa-keyboard"></i> A typed answer</span><span><i class="fas fa-file-arrow-up"></i> A PDF or photo</span>' +
      '</div>';
    m.body.innerHTML = h;
    m.foot.innerHTML = '<button type="button" class="cr-btn primary" data-a="x">Close</button>';
    m.foot.querySelector('[data-a="x"]').onclick = function () { m.close(); };
    m.body.addEventListener('click', function (e) {
      var b = e.target.closest('[data-pv]'); if (!b) return;
      var r = res[Number(b.dataset.i)]; if (!r) return;
      if (b.dataset.pv === 'dl') { download(r.url, r.name, b); return; }
      var box = m.body.querySelector('[data-v="' + b.dataset.i + '"]');
      if (!box.hidden) { box.hidden = true; box.innerHTML = ''; b.innerHTML = '<i class="fas fa-eye"></i> Preview'; return; }
      var vk = viewKind(r), src = esc(r.url);
      box.innerHTML = vk === 'pdf' ? '<iframe src="' + src + '#toolbar=0" title="' + esc(r.name) + '"></iframe>'
        : vk === 'img' ? '<img src="' + src + '" alt="' + esc(r.name) + '">'
        : vk === 'video' ? '<video src="' + src + '" controls controlsList="nodownload" playsinline></video>'
        : '<audio src="' + src + '" controls></audio>';
      box.hidden = false;
      b.innerHTML = '<i class="fas fa-eye-slash"></i> Hide';
    });
    var bdHost = m.body.querySelector('#wtPrevBoard');
    if (bdHost) ensureBoard().then(function (T) {
      if (!bdHost.isConnected) return; var t = boardOf(it), n = t.pages.length;
      bdHost.innerHTML = '<div class="row"><span>Work through it as a student would<small>' + n + ' page' + (n === 1 ? '' : 's') + (t.marks ? ' · ' + t.marks + ' marks' : '') + ' · nothing you do is saved</small></span><button type="button" class="cr-btn primary"><i class="fas fa-user-graduate"></i> Try it</button></div>';
      bdHost.insertBefore(T.picture(t, '', 0, 1000), bdHost.firstChild);
      bdHost.querySelector('button').onclick = bdHost.firstChild.onclick = function () { T.work({ title: it.title, subjectId: it.subjectId, task: t, preview: true }); };
    }).catch(function (e) { bdHost.innerHTML = '<div class="cr-empty">' + esc(e.message || e) + '</div>'; });
    var ideHost = m.body.querySelector('#wtPrevIde');
    if (ideHost) ensureCodeLab().then(function (CL) {
      if (!ideHost.isConnected) return;
      ideHost.innerHTML = '';
      lab = CL.mount(ideHost, { build: { id: 'preview_' + it.id, codeFiles: cleanFiles(tool.codeFiles), codeActive: tool.codeActive || '' }, canEdit: false, title: it.title || 'Starter code' });
    }).catch(function (e) { ideHost.innerHTML = '<div class="cr-empty">' + esc(e.message || e) + '</div>'; });
  }

  global.WorkTools = {
    isIct: isIct, ideOf: ideOf, hasCode: hasCode, boardOf: boardOf, hasBoard: hasBoard, toolName: toolName, ensureBoard: ensureBoard,
    mountStudentBoard: mountStudentBoard, openBoardView: openBoardView, boardPdf: boardPdf, drawFile: drawFile,
    toolsField: toolsField, mountStudentIde: mountStudentIde, checkCodeSize: checkCodeSize,
    openCodeView: openCodeView, inkSource: inkSource, codePdf: codePdf,
    previewItem: previewItem, ensureCodeLab: ensureCodeLab
  };
})(window);
