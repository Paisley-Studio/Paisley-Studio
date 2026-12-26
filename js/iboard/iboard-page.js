/* Paisley iBoard: the full-screen page a board opens into. Pens, maths figures, eraser, pages and notes.
   The smart pen turns a rough drawing into the perfect figure after a short pause; undo gives the drawing back.

     IBoardPage.open({ board, uid, readOnly, onClose })  -> { board, close(force) }

   Saving: a page saves 1.5 seconds after the last change, in a transaction that checks the page's
   `rev`. Every change is also kept on this device until the server has it. Nothing is ever written
   over: if a page was changed somewhere else meanwhile, this window's version becomes a new page. */
var IBoardPage = (function () {
  'use strict';
  var C = IBoardCore, M = IBoardMaths, D = IBoardDraw, W = C.W, H = C.H, MAX_PAGES = 50;
  var COLOURS = [['#263331', 'Black'], ['#2F6FDE', 'Blue'], ['#E74C3C', 'Red'], ['#1d8b57', 'Green'], ['#7B4FD6', 'Purple'], ['#F08C2E', 'Orange']];
  var PAPERS = [['plain', 'Plain'], ['grid', 'Squares'], ['lines', 'Lines']];
  function db() { return firebase.firestore(); }
  function stamp() { return firebase.firestore.FieldValue.serverTimestamp(); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  var CSS = '.ibp{position:fixed;inset:0;z-index:9000;background:var(--sage,#E5F2EF);display:flex;flex-direction:column;font-family:var(--font);color:var(--ink)}' +
    '.ibp-bar{display:flex;align-items:center;gap:.45rem;padding:.55rem .8rem;background:var(--surface,#fff);border-bottom:1px solid var(--line);flex-wrap:wrap}.ibp-bar .sp{flex:1}.ibp-t{min-width:0;margin:0 .4rem}.ibp-t b{display:block;font-size:.92rem;max-width:44vw;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ibp-t span{font-size:.72rem;color:var(--muted);font-weight:600}' +
    '.ibp button{font-family:inherit}.ibp-b{min-width:38px;height:38px;border-radius:9px;border:1px solid var(--line);background:var(--surface,#fff);color:var(--ink);cursor:pointer;font-size:.85rem;font-weight:700;padding:0 .6rem;display:inline-flex;align-items:center;justify-content:center;gap:.4rem}.ibp-b:hover{border-color:var(--brand)}.ibp-b[aria-pressed=true]{background:var(--brand-deep);border-color:var(--brand-deep);color:#fff}.ibp-b:disabled{opacity:.4;cursor:not-allowed}' +
    '.ibp-b:focus-visible,.ibp-c:focus-visible{outline:2px solid var(--brand);outline-offset:2px}.ibp-c{width:28px;height:28px;border-radius:50%;border:3px solid var(--surface,#fff);box-shadow:0 0 0 1px var(--line);cursor:pointer;padding:0}.ibp-c[aria-pressed=true]{box-shadow:0 0 0 2.5px var(--brand-deep)}.ibp-sep{width:1px;height:24px;background:var(--line);margin:0 .2rem}' +
    '.ibp-main{flex:1;display:flex;min-height:0}.ibp-stage{flex:1;min-width:0;display:grid;place-items:center;padding:14px;overflow:hidden;position:relative}.ibp canvas{background:#fff;border-radius:8px;box-shadow:0 10px 34px rgba(36,95,90,.16);touch-action:none;display:block}.ibp canvas.draw{cursor:crosshair}.ibp canvas.pick{cursor:default}' +
    '.ibp-in{display:flex;gap:.4rem;margin:0}.ibp-in input{width:250px;height:38px;border:1px solid var(--line);border-radius:9px;padding:0 .7rem;font:600 .85rem var(--font);color:var(--ink);background:var(--surface,#fff);min-width:0}.ibp-in input:focus{outline:2px solid var(--brand);outline-offset:1px}' +
    '.ibp-fig{position:absolute;left:50%;bottom:12px;transform:translateX(-50%);display:flex;flex-wrap:wrap;align-items:center;gap:.4rem;padding:.5rem .6rem;background:var(--surface,#fff);border:1px solid var(--line);border-radius:12px;box-shadow:0 8px 26px rgba(36,95,90,.2);width:max-content;max-width:calc(100% - 16px);z-index:2}.ibp-fig.up{bottom:auto;top:12px}.ibp-fig[hidden]{display:none}.ibp-fig>b{font-size:.85rem;padding:0 .3rem}.ibp-fig .ibp-in input{width:200px}.ibp-fig p{flex-basis:100%;margin:0;padding:0 .3rem;font-size:.78rem;font-weight:700;color:#b8362a}.ibp-fig p:empty{display:none}' +
    '.ibp-notes{width:310px;background:var(--surface,#fff);border-left:1px solid var(--line);display:flex;flex-direction:column;padding:1rem;gap:.6rem}.ibp-notes[hidden]{display:none}.ibp-notes label{font-weight:800;font-size:.85rem}.ibp-notes textarea{flex:1;resize:none;border:1.5px solid var(--line);border-radius:10px;padding:.8rem;font:500 .9rem/1.6 var(--font);color:var(--ink);background:var(--paper)}.ibp-notes textarea:focus{outline:none;border-color:var(--brand)}' +
    '.ibp-save{font-size:.76rem;font-weight:700;color:var(--muted)}.ibp-save.bad{color:#b8362a}.ibp-load{font-weight:700;color:var(--muted)}' +
    '@media(max-width:760px){.ibp-main{flex-direction:column}.ibp-stage{place-items:start center}.ibp-fig,.ibp-fig.up{top:auto;bottom:8px}.ibp-notes{width:auto;height:34vh;border-left:0;border-top:1px solid var(--line)}.ibp-b{min-width:36px;padding:0 .45rem}.ibp-b .w{display:none}.ibp-in{flex:1 1 100%}.ibp-in input,.ibp-fig .ibp-in input{flex:1;width:auto}}';

  var EXAMPLES = ['3 x 6 x 4 cm', 'cube 5', 'rectangle 3 x 6', 'circle 5 cm', 'triangle 3 4 5', 'y = x^2 - 2x - 3', '(-1, 0) (0, -3) (3, 0)'];
  function drawPaper(x, kind) {
    x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
    if (kind === 'plain') return;
    x.strokeStyle = 'rgba(47,111,222,.15)'; x.lineWidth = 1; x.beginPath();
    for (var y = 50; y < H; y += 50) { x.moveTo(0, y); x.lineTo(W, y); }
    if (kind === 'grid') for (var v = 50; v < W; v += 50) { x.moveTo(v, 0); x.lineTo(v, H); }
    x.stroke();
  }

  function open(o) {
    if (!document.getElementById('ibp-css')) { var st = document.createElement('style'); st.id = 'ibp-css'; st.textContent = CSS; document.head.appendChild(st); }
    var b = o.board, ro = !!o.readOnly, ref = db().collection('iboards').doc(b.id), closed = false, before = document.activeElement;
    var pages = [], at = 0, tool = 'pen', colour = COLOURS[0][0], width = 5, live = null, erasing = null, timer = null, saving = null, denied = false, frame = 0,
      sel = null, drag = null, group = null, plays = [], calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    function B(a, icon, label, more) { return '<button type="button" class="ibp-b" data-p="' + a + '" title="' + label + '" aria-label="' + label + '"' + (more || '') + '><i class="fas ' + icon + '" aria-hidden="true"></i></button>'; }
    var root = document.createElement('div');
    root.className = 'ibp'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', b.title);
    root.innerHTML = '<div class="ibp-bar">' + B('close', 'fa-arrow-left', 'Back to iBoard') + '<div class="ibp-t"><b>' + esc(b.title) + '</b><span>' + esc([lmzSubjectLabel(b.subjectId) + ' ' + C.classLabel(b), b.topic].filter(Boolean).join(' · ')) + '</span></div><span class="ibp-save" role="status"></span><span class="sp"></span>' +
      B('prev', 'fa-chevron-left', 'Previous page') + '<span class="ibp-save" data-no></span>' + B('next', 'fa-chevron-right', 'Next page') + (ro ? '' : B('add', 'fa-plus', 'Add a page') + B('drop', 'fa-trash-can', 'Delete this page')) +
      '<span class="ibp-sep"></span><button type="button" class="ibp-b" data-p="notes" aria-pressed="true"><i class="fas fa-note-sticky" aria-hidden="true"></i> <span class="w">Notes</span></button></div>' +
      (ro ? '' : '<div class="ibp-bar" role="toolbar" aria-label="Drawing">' + B('pick', 'fa-arrow-pointer', 'Select a figure to move or change it', ' data-tool') + B('smart', 'fa-wand-magic-sparkles', 'Smart pen: draw a rough shape, box or cube and it becomes perfect', ' data-tool') + B('pen', 'fa-pen', 'Pen', ' data-tool') + B('mark', 'fa-highlighter', 'Highlighter', ' data-tool') + B('rub', 'fa-eraser', 'Eraser', ' data-tool') + '<span class="ibp-sep"></span>' +
        COLOURS.map(function (c) { return '<button type="button" class="ibp-c" data-c="' + c[0] + '" style="background:' + c[0] + '" title="' + c[1] + '" aria-label="' + c[1] + '"></button>'; }).join('') + '<span class="ibp-sep"></span>' +
        [[3, 'Thin'], [5, 'Medium'], [10, 'Thick']].map(function (w) { return '<button type="button" class="ibp-b" data-w="' + w[0] + '">' + w[1] + '</button>'; }).join('') + '<span class="ibp-sep"></span>' +
        B('undo', 'fa-rotate-left', 'Undo') + B('redo', 'fa-rotate-right', 'Redo') + B('wipe', 'fa-broom', 'Clear the drawing') + '<span class="ibp-sep"></span><button type="button" class="ibp-b" data-p="paper" title="Change the paper"><i class="fas fa-table-cells" aria-hidden="true"></i> <span data-paper></span></button><span class="ibp-sep"></span>' +
        '<form class="ibp-in" data-make><input type="text" list="ibpEx" maxlength="120" autocomplete="off" spellcheck="false" placeholder="3 x 6 x 4 or y = x^2 - 2x" aria-label="Type sizes or an equation"><datalist id="ibpEx">' + EXAMPLES.map(function (t) { return '<option value="' + t + '"></option>'; }).join('') + '</datalist><button class="ibp-b">Draw</button></form></div>') +
      '<div class="ibp-main"><div class="ibp-stage"><div class="ibp-load"><i class="fas fa-spinner fa-spin" aria-hidden="true"></i> Opening board…</div></div><aside class="ibp-notes"><label for="ibpNotes">Notes for this page</label><textarea id="ibpNotes" maxlength="20000" placeholder="' + (ro ? 'No notes on this page.' : 'Type your notes. They save by themselves.') + '" ' + (ro ? 'readonly' : '') + ' disabled></textarea></aside></div>';
    document.body.appendChild(root);
    var overflow = document.body.style.overflow; document.body.style.overflow = 'hidden';
    var stage = root.querySelector('.ibp-stage'), notes = root.querySelector('textarea'), status = root.querySelector('.ibp-save'), canvas = document.createElement('canvas'), x = canvas.getContext('2d');
    canvas.className = ro ? '' : 'draw'; canvas.setAttribute('aria-label', 'Drawing area');
    var fig = document.createElement('div'); fig.className = 'ibp-fig'; fig.hidden = true; D.font(getComputedStyle(root).fontFamily);
    if (window.innerWidth <= 760) { root.querySelector('.ibp-notes').hidden = true; root.querySelector('[data-p=notes]').setAttribute('aria-pressed', 'false'); }

    /* ---------- pages ---------- */
    function cur() { return pages[at]; }
    function make(order) { return { id: ref.collection('pages').doc().id, order: order, ink: [], notes: '', paper: C.gridFor(b.subjectId), rev: 0, change: 0, saved: 0, undo: [], redo: [] }; }
    function fromDoc(d) { var v = d.data(); return Object.assign(make(v.order || 0), { id: d.id, ink: C.readInk(v.ink), notes: String(v.notes || ''), paper: PAPERS.some(function (p) { return p[0] === v.paper; }) ? v.paper : 'plain', rev: v.rev || 0 }); }
    function after(i) { var a = pages[i].order, n = pages[i + 1]; return n ? (a + n.order) / 2 : a + 1; }
    /* This window's work as a page of its own, next to the version that is on the server. */
    function keepBoth(i, mineNow) { var p = Object.assign(make(after(i)), mineNow); pages.splice(i + 1, 0, p); touch(p); return p; }

    /* ---------- kept on this device until the server has it ---------- */
    var KEY = 'iboard:' + o.uid + ':' + b.id + ':';
    function hold(p) { try { localStorage.setItem(KEY + p.id, JSON.stringify({ order: p.order, ink: JSON.stringify(p.ink), notes: p.notes, paper: p.paper, rev: p.rev })); } catch (e) { /* device storage full: the server copy still saves */ } }
    function letGo(id) { try { localStorage.removeItem(KEY + id); } catch (e) { /* storage blocked */ } }
    function held() {
      var out = [];
      try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k.indexOf(KEY) === 0) out.push(Object.assign({ id: k.slice(KEY.length) }, JSON.parse(localStorage.getItem(k)))); } } catch (e) { /* storage blocked */ }
      return out;
    }
    function recover() {
      var n = 0;
      held().forEach(function (h) {
        var i = pages.findIndex(function (p) { return p.id === h.id; }), work = { ink: C.readInk(h.ink), notes: String(h.notes || ''), paper: h.paper };
        n++;
        if (i === -1) { var p = Object.assign(make(h.order || 1), work, h.rev ? {} : { id: h.id }); pages.push(p); touch(p); if (p.id !== h.id) letGo(h.id); }
        else if (pages[i].rev === h.rev) { Object.assign(pages[i], work); touch(pages[i]); }
        else { letGo(h.id); keepBoth(i, work); }
      });
      if (n) { pages.sort(function (a, c) { return a.order - c.order; }); PaisleyUI.toast('Work that had not been saved was brought back', 'success'); }
    }

    /* ---------- saving ---------- */
    function say(t, bad) { status.textContent = t; status.classList.toggle('bad', !!bad); }
    function dirty() { return pages.filter(function (p) { return p.change !== p.saved; }); }
    function touch(p) { p.change++; hold(p); say('Saving…'); clearTimeout(timer); timer = setTimeout(save, 1500); }
    function thumb() {
      var c = document.createElement('canvas'); c.width = 400; c.height = 225;
      var t = c.getContext('2d'); t.scale(c.width / W, c.height / H); drawPaper(t, pages[0].paper);
      D.all(t, pages[0].ink, function (s) { return s.w < 7 ? { s: Object.assign({}, s, { w: 7 }) } : s; });
      var u = c.toDataURL('image/webp', 0.6); return pages[0].ink.length && u.length < 60000 ? u : '';
    }
    function meta() { return { pageCount: pages.length, words: pages.map(function (p) { return p.notes; }).join(' ').replace(/\s+/g, ' ').trim().slice(0, 140), thumb: thumb(), updatedAt: stamp() }; }
    function save() {
      clearTimeout(timer);
      if (ro) return Promise.resolve();
      if (saving) return saving;
      var p = dirty()[0]; if (!p) return Promise.resolve();
      var seen = p.change, pref = ref.collection('pages').doc(p.id), data = { order: p.order, ink: JSON.stringify(p.ink), notes: p.notes, paper: p.paper, rev: p.rev + 1, updatedAt: stamp() }, clash = null;
      say('Saving…');
      saving = db().runTransaction(function (t) {
        clash = null;
        return t.get(pref).then(function (d) {
          if ((d.exists ? d.data().rev || 0 : 0) !== p.rev) { clash = d; return; }
          t.set(pref, data); t.update(ref, meta());
        });
      }).then(function () {
        saving = null; denied = false;
        if (clash) return settle(p, clash);
        p.rev++; p.saved = seen;
        if (p.change === seen) letGo(p.id); else hold(p);
        if (dirty().length) return save();
        say('Saved');
      }).catch(function (e) {
        saving = null; denied = e.code === 'permission-denied' || e.code === 'not-found';
        console.warn('iboard save:', e.code || e);
        say(e.code === 'not-found' ? 'This board was deleted. Your work is kept on this device.' : denied ? 'iBoard was switched off here. Your work is kept on this device.' : 'Not saved yet. Kept on this device, trying again.', true);
        if (!denied && !closed) { clearTimeout(timer); timer = setTimeout(save, 6000); }
        return 'failed';
      });
      return saving;
    }
    function settle(p, d) {
      var i = pages.indexOf(p), work = { ink: p.ink, notes: p.notes, paper: p.paper };
      letGo(p.id);
      if (i === -1) return save();
      if (d.exists) { pages[i] = fromDoc(d); keepBoth(i, work); if (at >= i) at++; PaisleyUI.toast('This page was changed in another window. Both versions are kept, side by side.', 'warning'); }
      else { pages[i] = Object.assign(make(p.order), work); touch(pages[i]); }
      show(); return save();
    }

    /* ---------- drawing ---------- */
    function fit() {
      var r = stage.getBoundingClientRect(), k = Math.max(0.1, Math.min((r.width - 28) / W, (r.height - 28) / H)), d = Math.min(3, window.devicePixelRatio || 1);
      canvas.style.width = Math.round(W * k) + 'px'; canvas.style.height = Math.round(H * k) + 'px';
      canvas.width = Math.round(W * k * d); canvas.height = Math.round(H * k * d); paint();
    }
    function paint() {
      if (!pages.length) return;
      x.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
      drawPaper(x, cur().paper); 
      var now = performance.now(), more = false;
      D.all(x, cur().ink, function (s) { var a = plays.filter(function (q) { return q.f === s; })[0], t = a ? Math.min(1, (now - a.from) / a.ms) : 1; if (t < 1) more = true; return { s: s, t: t }; });
      if (live) D.item(x, live);
      if (sel && cur().ink.indexOf(sel) === -1) pick(null);
      if (sel) frameSel();
      if (more) repaint(); else plays = [];
    }
    function repaint() { if (!frame) frame = requestAnimationFrame(function () { frame = 0; paint(); }); }
    function point(e) { var r = canvas.getBoundingClientRect(); return [Math.max(0, Math.min(W, (e.clientX - r.left) / r.width * W)), Math.max(0, Math.min(H, (e.clientY - r.top) / r.height * H))]; }
    function remember(was) { var p = cur(); p.undo.push(was); if (p.undo.length > 80) p.undo.shift(); p.redo = []; touch(p); buttons(); }
    /* Checks the whole way from the last point, so a quick swipe misses nothing. */
    function rub(e) {
      var q = point(e), from = erasing.at || q, n = Math.max(1, Math.ceil(Math.hypot(q[0] - from[0], q[1] - from[1]) / 10)), p = cur();
      var left = p.ink.filter(function (s) { for (var i = 1; i <= n; i++) if (C.hits(s, from[0] + (q[0] - from[0]) * i / n, from[1] + (q[1] - from[1]) * i / n, 12)) return false; return true; });
      erasing.at = q; if (left.length !== p.ink.length) { p.ink = left; repaint(); }
    }
    canvas.addEventListener('pointerdown', function (e) {
      if (ro || e.button || live || erasing || drag || !e.isPrimary) return;
      e.preventDefault(); if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur(); canvas.setPointerCapture(e.pointerId);
      if (tool === 'pick') return grab(e);
      pick(null); if (group) clearTimeout(group.timer);
      if (tool === 'rub') { erasing = { id: e.pointerId, was: cur().ink }; rub(e); return; }
      if (C.full(cur().ink)) { PaisleyUI.toast('This page is full. Add a new page to carry on.', 'warning'); return; }
      live = { c: colour, w: tool === 'mark' ? width * 7 : width, p: point(e), id: e.pointerId }; if (tool === 'mark') live.h = 1;
      repaint();
    });
    canvas.addEventListener('pointermove', function (e) {
      if (erasing && erasing.id === e.pointerId) return rub(e);
      if (drag && drag.id === e.pointerId) return pull(e);
      if (!live || live.id !== e.pointerId) return;
      var all = e.getCoalescedEvents ? e.getCoalescedEvents() : []; (all.length ? all : [e]).forEach(function (v) { var q = point(v); live.p.push(q[0], q[1]); });
      repaint();
    });
    function lift(e) {
      if (drag && drag.id === e.pointerId) { var d = drag; drag = null; if (d.was !== cur().ink) remember(d.was); figure(); return; }
      if (erasing && erasing.id === e.pointerId) { var was = erasing.was; erasing = null; if (was !== cur().ink) remember(was); return; }
      if (!live || live.id !== e.pointerId) return;
      var s = { c: live.c, w: live.w, p: C.tidy(live.p) }, old = cur().ink; if (live.h) s.h = 1; live = null;
      cur().ink = old.concat([s]); remember(old); repaint();
      if (tool === 'smart') gather(s);
    }
    canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift);

    /* ---------- the smart pen: strokes drawn one after another are read together ----------
       group.raw is what the hand drew, group.now is what stands for it on the page, so a line that was
       tidied on its own can still become one edge of a cube. */
    function ungroup() { if (group) clearTimeout(group.timer); group = null; }
    function gather(s) {
      var now = Date.now(); if (!group || group.page !== cur() || now - group.at > 7000 || group.raw.length >= 16) { ungroup(); group = { page: cur(), raw: [], now: [], fresh: [] }; }
      group.raw.push(s); group.now.push(s); group.fresh.push(s); group.at = now; clearTimeout(group.timer); group.timer = setTimeout(perfect, 900);
    }
    function perfect() {
      if (closed || !group || group.page !== cur() || live) return;
      var g = group, p = cur(), pen = g.raw.length && { c: g.raw[g.raw.length - 1].c, w: g.raw[g.raw.length - 1].w };
      function read(list) { return M.read(list.map(function (s) { return s.p; }), pen); }
      function here(s) { return p.ink.indexOf(s) !== -1; }
      if (!g.now.every(here)) { g.raw = g.fresh.filter(here); g.now = g.raw.slice(); g.fresh = g.raw.slice(); if (!g.raw.length) return ungroup(); } /* an earlier one was changed or rubbed out */
      var f = read(g.raw), gone = g.now;
      if (!f && g.fresh.length < g.raw.length) { f = read(g.fresh); gone = g.fresh; }
      if (!f) return;
      var was = p.ink; p.ink = was.filter(function (s) { return gone.indexOf(s) === -1; }).concat([f]);
      g.now = g.now.filter(function (s) { return gone.indexOf(s) === -1; }).concat([f]); g.fresh = []; g.at = Date.now();
      if (f.k === 'box' && M.whole(g.raw.map(function (s) { return s.p; }))) ungroup();
      remember(was); play(f); pick(f);
    }
    function play(f) { if (!calm) plays.push({ f: f, from: performance.now(), ms: f.k === 'graph' ? 1100 : f.k === 'text' ? 450 * f.t.length : f.k === 'table' ? 220 * f.t[0].length : 260 }); repaint(); }

    /* ---------- figures: pick, move, size, turn, change ---------- */
    function pick(f) { if (sel === f) return; sel = f; figure(); repaint(); }
    function swap(f, g) { cur().ink = cur().ink.map(function (s) { return s === f ? g : s; }); if (sel === f) sel = g; }
    function change(f, g) { var was = cur().ink; swap(f, g); remember(was); figure(); repaint(); }
    function put(f, near) {
      if (C.full(cur().ink)) { PaisleyUI.toast('This page is full. Add a new page to carry on.', 'warning'); return; }
      var m = f.k === 'text' || f.k === 'table' ? 0 : f.k === 'box' ? 90 : 45, b, at, taken = cur().ink.filter(function (s) { return !s.h; }).map(function (s) { var a = M.bounds(s.k ? s : { p: s.p }), e = /^(graph|box|poly)$/.test(s.k) ? 40 : 0; return { p: [a[0] - e, a[1] - e, a[2] + e, a[3] + e] }; });
      function seat() { b = M.bounds(f); at = M.place(taken, b[2] - b[0] + 2 * m, b[3] - b[1] + 2 * m, near); }
      seat(); if (at[2] && f.k === 'graph') { f = Object.assign({}, f, { gw: 420, gh: 330 }); seat(); }
      if (at[2]) PaisleyUI.toast('This page is nearly full, so some things overlap. Move them, or add a page.', 'warning');
      f = M.move(f, at[0] + m - b[0], at[1] + m - b[1]); var was = cur().ink; cur().ink = was.concat([f]); remember(was); play(f); return f;
    }
    /* Handles keep their size on the screen however small the board is shown. */
    function per() { return W / Math.max(1, canvas.getBoundingClientRect().width); }
    function spots() { var b = M.bounds(sel), o = 12 * per(); return { box: [b[0] - o, b[1] - o, b[2] + o, b[3] + o], size: [b[2] + o, b[3] + o], turn: sel.k === 'box' ? [b[2] + o, b[1] - o] : null }; }
    function frameSel() {
      var s = spots(), k = per(); x.save(); x.strokeStyle = '#2b9b8f'; x.lineWidth = 1.6 * k; x.setLineDash([6 * k, 5 * k]); x.strokeRect(s.box[0], s.box[1], s.box[2] - s.box[0], s.box[3] - s.box[1]); x.setLineDash([]);
      [s.size, s.turn].forEach(function (h, i) { if (!h) return; x.beginPath(); x.arc(h[0], h[1], 8 * k, 0, 7); x.fillStyle = i ? '#2b9b8f' : '#fff'; x.fill(); x.lineWidth = 2.4 * k; x.stroke(); });
      x.restore();
    }
    function grab(e) {
      var q = point(e), r = (e.pointerType === 'touch' ? 24 : 14) * per(), s = sel && spots(), mode = 'move';
      function on(h) { return h && Math.hypot(h[0] - q[0], h[1] - q[1]) <= r; }
      if (s && on(s.size)) mode = 'size'; else if (s && on(s.turn)) mode = 'turn';
      else {
        var all = cur().ink.filter(function (f) { return f.k; }).reverse(), area = function (f) { var b = M.bounds(f); return (b[2] - b[0]) * (b[3] - b[1]); };
        var f = all.filter(function (f) { return C.hits(f, q[0], q[1], r / 2); })[0] || all.filter(function (f) { return f.k !== 'line' && M.hits(f, q[0], q[1], 0); }).sort(function (a, c) { return area(a) - area(c); })[0] || null;
        pick(f); if (!f) return;
      }
      drag = { id: e.pointerId, mode: mode, from: q, f: sel, was: cur().ink, b: M.bounds(sel) };
    }
    function pull(e) {
      var q = point(e), d = drag, b = d.b, dx = q[0] - d.from[0], dy = q[1] - d.from[1], g;
      if (d.was === cur().ink && Math.hypot(dx, dy) < 4 * per()) return;
      if (d.mode === 'move') { var mx = (b[0] + b[2]) / 2, my = (b[1] + b[3]) / 2; g = M.move(d.f, Math.max(-mx, Math.min(W - mx, dx)), Math.max(-my, Math.min(H - my, dy))); }
      else if (d.mode === 'size') g = M.scale(d.f, Math.max(0.05, (b[2] - b[0] + dx) / Math.max(1, b[2] - b[0])), Math.max(0.05, (b[3] - b[1] + dy) / Math.max(1, b[3] - b[1])));
      else { g = Object.assign({}, d.f, { a: d.f.a + dx / 160, e: Math.max(-1.45, Math.min(1.45, d.f.e + dy / 200)) }); }
      swap(sel, g); repaint();
    }
    /* The small bar for the figure in hand. */
    function figure() {
      if (ro) return;
      var f = sel; fig.hidden = !f; if (!f) { fig.innerHTML = ''; return; }
      var b = M.bounds(f), can = f.k === 'graph' || f.k === 'box' || (f.k === 'poly' && f.g !== 'quad') || (f.k === 'ellipse' && f.rx === f.ry), ways = M.facts(f).length || f.k === 'graph';
      var hint = f.k === 'graph' ? 'Equation' : f.k === 'box' ? '3 x 6 x 4 cm' : f.k === 'ellipse' ? 'Radius' : f.g === 'tri' ? 'Sides: 3 4 5' : '3 x 6 cm';
      fig.classList.toggle('up', (b[1] + b[3]) / 2 > H * 0.55);
      fig.innerHTML = '<b>' + M.name(f) + '</b>' + (can ? '<form class="ibp-in" data-fit><input type="text" maxlength="120" autocomplete="off" spellcheck="false" aria-label="' + hint + '" placeholder="' + hint + '" value="' + esc(M.sizeText(f)) + '"><button class="ibp-b">Set</button></form>' : '') +
        (ways ? '<button type="button" class="ibp-b" data-f="work"><i class="fas fa-list-ol" aria-hidden="true"></i> Working</button>' : '') +
        (f.k === 'graph' ? '<button type="button" class="ibp-b" data-f="table"><i class="fas fa-table" aria-hidden="true"></i> Table</button><button type="button" class="ibp-b" data-f="points" aria-pressed="' + !!f.m + '">Key points</button>' + B('', 'fa-magnifying-glass-plus', 'Zoom in', ' data-f="in"') + B('', 'fa-magnifying-glass-minus', 'Zoom out', ' data-f="out"') : '') +
        B('', 'fa-copy', 'Make a copy', ' data-f="copy"') + B('', 'fa-trash-can', 'Delete this figure', ' data-f="del"') + '<p role="alert"></p>';
    }
    function act(a) {
      var f = sel, dark = COLOURS[0][0]; if (!f) return;
      if (a === 'work') put({ k: 'text', c: dark, w: 3, x: 0, y: 0, z: 28, t: f.k === 'graph' ? M.working(f.q) : M.facts(f) }, f);
      if (a === 'table') put({ k: 'table', c: dark, w: 3, x: 0, y: 0, z: 24, t: M.values(f.q, f.v) }, f);
      if (a === 'points') change(f, Object.assign({}, f, { m: f.m ? 0 : 1 }));
      if (a === 'in' || a === 'out') { var k = a === 'in' ? 0.5 : 2, v = f.v, mx = (v[0] + v[1]) / 2, my = (v[2] + v[3]) / 2, n = [mx + (v[0] - mx) * k, mx + (v[1] - mx) * k, my + (v[2] - my) * k, my + (v[3] - my) * k], g = Object.assign({}, f, { v: n }); if (n[1] - n[0] > 1e-3 && M.valid(g)) change(f, g); }
      if (a === 'copy') { var c = put(Object.assign({}, f), f); if (c) { tool = 'pick'; pick(c); buttons(); } }
      if (a === 'del') { var was = cur().ink; cur().ink = was.filter(function (s) { return s !== f; }); remember(was); pick(null); repaint(); }
    }
    root.addEventListener('submit', function (e) {
      e.preventDefault(); if (ro || !pages.length || live || drag) return;
      var i = e.target.querySelector('input'), f;
      try {
        if (e.target.hasAttribute('data-make')) { f = put(M.command(i.value, { c: colour, w: width, x: W / 2, y: H / 2 })); if (f) { i.value = ''; i.blur(); tool = 'pick'; pick(f); buttons(); } }
        else if (sel) { f = M.resize(sel, i.value); change(sel, f); play(f); }
      } catch (err) { if (e.target.hasAttribute('data-make')) PaisleyUI.toast(err.message, 'warning'); else fig.querySelector('p').textContent = err.message; }
    });
    function step(from, to) { var p = cur(); ungroup(); if (live || erasing || drag || !p[from].length) return; p[to].push(p.ink); p.ink = p[from].pop(); touch(p); repaint(); buttons(); }

    /* ---------- the bars ---------- */
    function press(sel, test) { root.querySelectorAll(sel).forEach(function (n) { n.setAttribute('aria-pressed', String(test(n))); }); }
    function buttons() {
      var p = cur(); function q(a) { return root.querySelector('[data-p=' + a + ']'); }
      root.querySelector('[data-no]').textContent = 'Page ' + (at + 1) + ' of ' + pages.length; q('prev').disabled = at === 0; q('next').disabled = at === pages.length - 1;
      if (ro) return;
      q('undo').disabled = !p.undo.length; q('redo').disabled = !p.redo.length; q('wipe').disabled = !p.ink.length; q('add').disabled = pages.length >= MAX_PAGES;
      root.querySelector('[data-paper]').textContent = PAPERS.filter(function (k) { return k[0] === p.paper; })[0][1];
      canvas.classList.toggle('pick', tool === 'pick'); press('[data-tool]', function (n) { return n.dataset.p === tool; }); press('[data-c]', function (n) { return n.dataset.c === colour; }); press('[data-w]', function (n) { return Number(n.dataset.w) === width; });
    }
    function show() { ungroup(); pick(null); notes.value = cur().notes; buttons(); repaint(); }
    function go(i) { if (i < 0 || i >= pages.length || live || erasing || drag) return; at = i; show(); }
    function drop() {
      var p = cur();
      PaisleyUI.confirm('Delete page ' + (at + 1) + ', its drawing and its notes? This cannot be undone.', { title: 'Delete page', confirmLabel: 'Delete page', danger: true }).then(function (yes) {
        if (!yes || closed) return;
        return Promise.resolve(saving).then(function () {
          var i = pages.indexOf(p); if (i === -1) return;
          p.saved = p.change; var rest = pages.filter(function (k) { return k !== p; }), w = db().batch();
          w.delete(ref.collection('pages').doc(p.id)); w.update(ref, { pageCount: Math.max(1, rest.length), updatedAt: stamp() });
          return w.commit().then(function () { letGo(p.id); i = pages.indexOf(p); pages.splice(i, 1); if (!pages.length) pages.push(make(1)); at = Math.min(at > i ? at - 1 : at, pages.length - 1); show(); });
        });
      }).catch(function () { PaisleyUI.toast('The page could not be deleted. Try again.', 'error'); });
    }
    root.addEventListener('click', function (e) {
      var t = e.target.closest('button'); if (!t || t.disabled) return;
      var a = t.dataset.p;
      if (a === 'close') return close();
      if (a === 'notes') { var n = root.querySelector('.ibp-notes'); n.hidden = !n.hidden; t.setAttribute('aria-pressed', String(!n.hidden)); return; }
      if (!pages.length) return;
      if (a === 'prev') return go(at - 1);
      if (a === 'next') return go(at + 1);
      if (ro) return;
      if (t.dataset.f) return act(t.dataset.f);
      if (t.dataset.c) { colour = t.dataset.c; if (sel) change(sel, Object.assign({}, sel, { c: colour })); if (tool === 'rub') tool = 'pen'; return buttons(); }
      if (t.dataset.w) { width = Number(t.dataset.w); return buttons(); }
      if (t.hasAttribute('data-tool')) { tool = a; ungroup(); if (a !== 'pick') pick(null); return buttons(); }
      if (a === 'undo') step('undo', 'redo');
      if (a === 'redo') step('redo', 'undo');
      if (a === 'wipe') { var was = cur().ink; cur().ink = []; remember(was); repaint(); }
      if (a === 'paper') { var i = PAPERS.findIndex(function (k) { return k[0] === cur().paper; }); cur().paper = PAPERS[(i + 1) % PAPERS.length][0]; touch(cur()); buttons(); repaint(); }
      if (a === 'add') { var p = make(after(at)); p.paper = cur().paper; pages.splice(at + 1, 0, p); touch(p); go(at + 1); }
      if (a === 'drop') drop();
    });
    notes.addEventListener('input', function () { if (ro || !pages.length) return; cur().notes = notes.value; touch(cur()); });
    function keys(e) {
      if (!pages.length || ro || drag || /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
      if (sel && (e.key === 'Delete' || e.key === 'Backspace')) { e.preventDefault(); return act('del'); }
      if (sel && e.key === 'Escape') return pick(null);
      if (sel && /^Arrow/.test(e.key)) { e.preventDefault(); return change(sel, M.move(sel, e.key === 'ArrowLeft' ? -10 : e.key === 'ArrowRight' ? 10 : 0, e.key === 'ArrowUp' ? -10 : e.key === 'ArrowDown' ? 10 : 0)); }
      if (!(e.ctrlKey || e.metaKey)) return;
      var k = e.key.toLowerCase(); if (k !== 'z' && k !== 'y') return;
      e.preventDefault(); if (k === 'y' || e.shiftKey) step('redo', 'undo'); else step('undo', 'redo');
    }
    function hidden() { if (document.visibilityState === 'hidden') save(); }
    function online() { if (dirty().length) save(); }
    document.addEventListener('keydown', keys); document.addEventListener('visibilitychange', hidden); window.addEventListener('online', online);
    var watch = new ResizeObserver(function () { if (pages.length) fit(); }); watch.observe(stage);

    /* Leaves only when everything is saved, or says that it is kept on this device. */
    function close(force) {
      if (closed) return;
      function end() {
        closed = true; clearTimeout(timer); ungroup(); watch.disconnect(); cancelAnimationFrame(frame);
        document.removeEventListener('keydown', keys); document.removeEventListener('visibilitychange', hidden); window.removeEventListener('online', online);
        document.body.style.overflow = overflow; root.remove(); if (before && before.focus) before.focus(); if (o.onClose) o.onClose();
      }
      if (force || ro || !dirty().length) return end();
      var late = setTimeout(function () { say('Still saving…'); }, 1200);
      Promise.race([Promise.resolve(saving).then(save), new Promise(function (r) { setTimeout(r, 5000, 'failed'); })]).then(function () {
        clearTimeout(late); if (closed) return;
        if (dirty().length) PaisleyUI.toast('Not saved online yet. Open this board again on this device to finish saving.', 'warning');
        end();
      });
    }

    ref.collection('pages').orderBy('order').get().then(function (q) {
      if (closed) return;
      pages = q.docs.map(fromDoc); if (!ro) recover(); if (!pages.length) pages.push(make(1));
      notes.disabled = false; stage.innerHTML = ''; stage.appendChild(canvas); stage.appendChild(fig); fit(); show(); if (!dirty().length) say(ro ? 'View only' : 'Saved');
    }).catch(function (e) {
      console.error('iboard open:', e); if (closed) return;
      stage.innerHTML = '<div class="ibp-load">This board could not be opened. Check your connection and try again.</div>';
    });
    root.querySelector('[data-p=close]').focus();
    return { board: b, close: close };
  }
  return { open: open };
})();
