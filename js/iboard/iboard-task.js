/* Paisley iBoard in homework and classwork: the Studio Desk makes a board, students work on it and hand it in,
   tutors and the desk open it checked. js/classroom/work-tools.js loads this and puts it in the forms.

     IBoardTask.make({ title, subjectId, value })   the desk's maker -> Promise<value | null>
     IBoardTask.work({ title, task, board, preview, save(text), hand() })   the student's board
     IBoardTask.look({ title, task, board, key, who, onMark })              read-only, with every answer checked
     IBoardTask.figure({ title, subjectId, one })   a plain board to draw on -> Promise<[page] | null>
     IBoardTask.picture(task, board, page, width, results) -> canvas

   What is stored:
     assignments/{id}.tools.board = { enabled, v: 1, pages: [{ ink: JSON, paper, notes, asks: [ask] }], check, bank, parts, lib, kid, key? }
     ask = { id, t: 'label' | 'circuit' | 'shape' | 'answer' | 'work', marks, q, x, y, px, py, parts, layout, kind, size }
     boardKeys/{kid} = { key: { askId: right answer } }   staff only; `key` is on the task too when students may check themselves
     submissions/{uid}.board = JSON of { v: 1, pages: [{ ink, paper }], say: { askId: text } } */
var IBoardTask = (function () {
  'use strict';
  var C = IBoardCore, M = IBoardMaths, S = IBoardScience, D = IBoardDraw, K = IBoardCheck, P = IBoardPage, BW = 210, BH = 44, MAX_TASK = 300000, MAX_WORK = 600000;
  var GREEN = '#1d8b57', AMBER = '#9a6200', RED = '#b8362a', DEEP = '#245F5A', DARK = '#263331';
  var SAYS = { right: ['fa-circle-check', GREEN, 'Right'], near: ['fa-circle-half-stroke', AMBER, 'Nearly'], part: ['fa-circle-half-stroke', AMBER, 'Part right'], wrong: ['fa-circle-xmark', RED, 'Not right yet'], empty: ['fa-circle', '#6b7f7b', 'Not done'], yours: ['fa-user-pen', DEEP, 'Your tutor marks this'], hidden: ['fa-lock', '#6b7f7b', 'Checked when marked'] };
  var KINDS = [['label', 'fa-tag', 'Label a diagram'], ['circuit', 'fa-bolt', 'Build a circuit'], ['shape', 'fa-shapes', 'Draw a shape'], ['answer', 'fa-keyboard', 'Type an answer'], ['work', 'fa-pen', 'Show working']];
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function icon(i) { return '<i class="' + (i === 'fa-circle' ? 'far ' : 'fas ') + i + '" aria-hidden="true"></i>'; }
  function uid() { return Math.random().toString(36).slice(2, 9); }
  function copy(v) { return JSON.parse(JSON.stringify(v)); }
  function btn(x, i, label, more) { return '<button type="button" class="ibp-b" data-x="' + x + '"' + (more || '') + '>' + icon(i) + ' ' + label + '</button>'; }

  var CSS = '.ibt.ibp-notes{width:356px;padding:0;gap:0;overflow:auto;font-size:.86rem}.ibt section{padding:.9rem 1rem;border-bottom:1px solid var(--line)}.ibt h4{margin:0 0 .5rem;font-size:.95rem;font-weight:800;display:flex;align-items:center;gap:.5rem}.ibt h4 span{margin-left:auto;font-size:.76rem;font-weight:700;color:var(--muted)}.ibt p{margin:.15rem 0 .5rem;line-height:1.5}.ibt .soft{color:var(--muted);font-weight:600;font-size:.8rem}' +
    '.ibt label{display:block;font-weight:700;font-size:.8rem;margin:.5rem 0 .2rem}.ibt.ibp-notes input:not([type=checkbox]),.ibt.ibp-notes select,.ibt.ibp-notes textarea{width:100%;box-sizing:border-box;border:1px solid var(--line);border-radius:8px;padding:.5rem .6rem;font:600 .88rem var(--font);color:var(--ink);background:var(--surface,#fff);flex:none;min-width:0}.ibt textarea{resize:vertical;min-height:64px;line-height:1.5!important}.ibt.ibp-notes input:focus,.ibt.ibp-notes select:focus,.ibt.ibp-notes textarea:focus{outline:2px solid var(--brand);outline-offset:0;border-color:var(--brand)}' +
    '.ibt-q{border:1px solid var(--line);border-radius:10px;padding:.65rem .7rem;margin-bottom:.6rem;background:var(--surface,#fff)}.ibt-q.on{border-color:var(--brand-deep);background:var(--paper)}.ibt-q header{display:flex;align-items:flex-start;gap:.5rem;font-weight:700;line-height:1.4}.ibt-q header>b{flex:none;width:24px;height:24px;border-radius:50%;background:var(--brand-deep);color:#fff;display:grid;place-items:center;font-size:.74rem}.ibt-q header>span{flex:1;padding-top:.1rem;overflow-wrap:anywhere;white-space:pre-line}.ibt-q header>em{font-style:normal;font-size:.74rem;color:var(--muted);white-space:nowrap;padding-top:.2rem}.ibt-q header .ibp-b{height:28px;min-width:28px;border:0;color:var(--muted);padding:0}' +
    '.ibt-l{display:flex;align-items:center;gap:.5rem;margin-bottom:.45rem}.ibt-l>b{flex:none;width:24px;height:24px;border-radius:50%;background:var(--brand-deep);color:#fff;display:grid;place-items:center;font-size:.74rem}.ibt.ibp-notes .ibt-l input:not([type=checkbox]){flex:1 1 0;width:auto}.ibt-l>i{flex:none;width:18px;text-align:center}.ibt-l .ibp-b{height:34px;min-width:34px;border:0;color:var(--muted);padding:0}.ibt-l small{flex-basis:100%}' +
    '.ibt-c{list-style:none;margin:.5rem 0 0;padding:0}.ibt-c li{display:flex;gap:.45rem;padding:.16rem 0;font-weight:600;line-height:1.4;font-size:.82rem}.ibt-c i{margin-top:.2rem}.ibt-s{display:flex;gap:.4rem;align-items:center;font-weight:700;font-size:.8rem;margin-top:.45rem}' +
    '.ibt-add{display:grid;grid-template-columns:1fr 1fr;gap:.45rem}.ibt-add .ibp-b{justify-content:flex-start;height:40px;font-size:.8rem}.ibt-ready .ibp-b{width:100%;justify-content:flex-start;margin-bottom:.4rem;height:auto;min-height:40px;padding:.45rem .7rem;text-align:left;line-height:1.35}' +
    '.ibt-p{display:grid;grid-template-columns:1fr auto auto auto;gap:.35rem;align-items:center;font-weight:700;margin:.3rem 0}.ibt-p .ibp-b{height:30px;min-width:30px}.ibt-p span{min-width:20px;text-align:center}.ibt-2{display:grid;grid-template-columns:1fr 84px;gap:.5rem}' +
    '.ibt .sw{display:flex;gap:.6rem;align-items:flex-start;font-weight:700;margin:.6rem 0;cursor:pointer}.ibt .sw input{margin-top:.15rem;width:17px;height:17px;accent-color:var(--brand-deep);flex:none}.ibt .sw small{display:block;font-weight:600;color:var(--muted);margin-top:.1rem;line-height:1.4}' +
    '.ibt-bank{display:flex;flex-wrap:wrap;gap:.35rem}.ibt-bank .ibp-b{height:32px;font-size:.8rem}.ibt-bank .used{opacity:.45;text-decoration:line-through}.ibt-tip{display:flex;gap:.5rem;align-items:center;padding:.7rem 1rem;background:var(--brand-deep);color:#fff;font-weight:700;line-height:1.4;position:sticky;top:0;z-index:1}.ibt-tip .ibp-b{margin-left:auto;height:32px}.ibt-score{font-size:1.35rem;font-weight:800;color:var(--brand-deep)}.ibp-b.go{background:var(--brand-deep);border-color:var(--brand-deep);color:#fff}' +
    '@media(max-width:760px){.ibt.ibp-notes{width:auto;height:40vh}.ibp:has(.ibt) .ibp-bar:first-child :is(.ibp-sep,[data-p=zout],[data-p=zfit],[data-p=zin],[data-p=hand],[data-p=full],[data-p=bare],[data-p=drop]:disabled){display:none}.ibp:has(.ibt) .ibp-bar{padding:.35rem .6rem;gap:.35rem}.ibp:has(.ibt) .ibp-t span{display:none}.ibp:has(.ibt) .ibp-bar[role=toolbar]{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none}.ibp:has(.ibt) .ibp-bar[role=toolbar]>*{flex:none}}';
  function style() { if (document.getElementById('ibt-css')) return; var s = document.createElement('style'); s.id = 'ibt-css'; s.textContent = CSS; document.head.appendChild(s); }

  /* ---------- the task in words, and from storage ---------- */
  function count(n, t) { t = /^(LED|LDR)$/.test(t) ? t : t.toLowerCase(); return n === 1 ? (/^[aeioL]/.test(t) ? 'an ' : 'a ') + t : n + ' ' + (/y$/.test(t) ? t.slice(0, -1) + 'ies' : /ch$/.test(t) ? t + 'es' : t + 's'); }
  function said(q) {
    if (q.t === 'circuit') { var l = Object.keys(q.parts || {}).map(function (k) { return count(q.parts[k], k); }); return (q.q ? q.q + '\n' : '') + 'Build a circuit with ' + (l.length > 1 ? l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1] : l[0] || 'the parts') + (q.layout ? (q.layout === 'series' ? ', in series' : ', in parallel') : '') + '.'; }
    if (q.t === 'shape') return (q.q ? q.q + '\n' : '') + 'Draw ' + count(1, q.kind) + (q.size ? ', ' + q.size : '') + '.';
    return q.q || (q.t === 'work' ? 'Show your working on the board.' : '');
  }
  function open(tool) { return { pages: (tool.pages || []).map(function (p) { return { ink: C.readInk(p.ink), paper: p.paper || 'plain', notes: p.notes || '', asks: copy(p.asks || []) }; }), check: !!tool.check, parts: !!tool.parts, lib: !!tool.lib, bank: tool.bank || null, key: tool.check ? tool.key || {} : null, kid: tool.kid || '' }; }
  function readWork(text) {
    var v = {}; try { v = JSON.parse(text || '{}') || {}; } catch (e) { /* not a board */ }
    var say = {}; Object.keys(v.say || {}).slice(0, 200).forEach(function (k) { say[k] = String(v.say[k]).slice(0, 4000); });
    return { pages: (Array.isArray(v.pages) ? v.pages : []).slice(0, 12).map(function (p) { return { ink: C.readInk(JSON.stringify((p && p.ink) || [])), paper: p && /^(plain|grid|lines)$/.test(p.paper) ? p.paper : 'plain' }; }), say: say };
  }
  function numbers(task) { var n = 0, o = {}; task.pages.forEach(function (p) { (p.asks || []).forEach(function (q) { o[q.id] = ++n; }); }); return o; }
  function started(w) { return !!w && (w.pages.some(function (p) { return p.ink.length; }) || Object.keys(w.say).some(function (k) { return w.say[k].trim(); })); }

  /* ---------- the label boxes on the page ---------- */
  function boxOf(q) { return [q.x - BW / 2, q.y - BH / 2, q.x + BW / 2, q.y + BH / 2]; }
  function boxes(x, asks, no, text, state, focus) {
    (asks || []).forEach(function (q) {
      if (q.t !== 'label') return; var b = boxOf(q), st = state && state[q.id], col = st && st !== 'empty' && st !== 'hidden' ? SAYS[st][1] : q.id === focus ? DEEP : '#6b7f7b', t = text(q);
      x.save(); x.lineCap = x.lineJoin = 'round';
      if (q.px !== undefined) { var ex = Math.max(b[0], Math.min(b[2], q.px)), ey = Math.max(b[1], Math.min(b[3], q.py)); if (Math.abs(q.px - q.x) > BW / 2) { ex = q.px < q.x ? b[0] : b[2]; ey = q.y; } x.strokeStyle = '#6b7f7b'; x.lineWidth = 2.4; x.beginPath(); x.moveTo(ex, ey); x.lineTo(q.px, q.py); x.stroke(); x.beginPath(); x.arc(q.px, q.py, 5.5, 0, 7); x.fillStyle = DARK; x.fill(); }
      x.beginPath(); x.rect(b[0], b[1], BW, BH); x.fillStyle = '#fff'; x.fill(); x.strokeStyle = col; x.lineWidth = q.id === focus ? 4 : 2.6; x.stroke();
      x.beginPath(); x.arc(b[0] + 22, q.y, 14, 0, 7); x.fillStyle = DEEP; x.fill(); D.label(x, '', 0, 0, 1, '#fff'); x.fillStyle = '#fff'; x.font = '800 17px Quicksand, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(no[q.id], b[0] + 22, q.y + 1);
      if (t) { var z = 23, room = BW - 48 - (st && SAYS[st] && st !== 'empty' ? 24 : 0); do { x.font = '700 ' + z + 'px Quicksand, sans-serif'; } while (x.measureText(t).width > room && --z > 15); x.fillStyle = DARK; x.textAlign = 'left';
        if (x.measureText(t).width > room && t.indexOf(' ') > 0) { /* a long name goes on two lines */
          x.font = '700 17px Quicksand, sans-serif'; var ws = t.split(' '), cut = 1, wide = Infinity; for (var k = 1; k < ws.length; k++) { var m = Math.max(x.measureText(ws.slice(0, k).join(' ')).width, x.measureText(ws.slice(k).join(' ')).width); if (m < wide) { wide = m; cut = k; } }
          x.fillText(ws.slice(0, cut).join(' '), b[0] + 42, q.y - 9, room); x.fillText(ws.slice(cut).join(' '), b[0] + 42, q.y + 10, room);
        } else x.fillText(t, b[0] + 42, q.y + 1, room); }
      else { x.strokeStyle = '#b9c7c4'; x.lineWidth = 2; x.setLineDash([5, 7]); x.beginPath(); x.moveTo(b[0] + 46, q.y + 11); x.lineTo(b[2] - 14, q.y + 11); x.stroke(); x.setLineDash([]); }
      if (t && (st === 'right' || st === 'near' || st === 'wrong')) { var a = b[2] - 24, c = q.y; x.strokeStyle = SAYS[st][1]; x.lineWidth = 4; x.beginPath(); if (st === 'wrong') { x.moveTo(a - 6, c - 6); x.lineTo(a + 6, c + 6); x.moveTo(a + 6, c - 6); x.lineTo(a - 6, c + 6); } else if (st === 'near') { x.moveTo(a - 8, c + 3); x.quadraticCurveTo(a - 4, c - 7, a, c); x.quadraticCurveTo(a + 4, c + 7, a + 8, c - 3); } else { x.moveTo(a - 8, c); x.lineTo(a - 2, c + 6); x.lineTo(a + 9, c - 7); } x.stroke(); }
      x.restore();
    });
  }
  function hitBox(asks, q) { return (asks || []).filter(function (k) { if (k.t !== 'label') return false; var b = boxOf(k); return q[0] >= b[0] - 6 && q[0] <= b[2] + 6 && q[1] >= b[1] - 6 && q[1] <= b[3] + 6; }).pop() || null; }
  function rects(asks) { return (asks || []).filter(function (q) { return q.t === 'label'; }).map(function (q) { return { p: boxOf(q) }; }); }

  /* Every name on a diagram becomes a numbered box beside the part it points to. The boxes never touch. */
  function fromNames(f, taken) {
    var out = D.names(f).slice(0, 24).map(function (n) { var left = n.px !== undefined && n.x < n.px, q = { id: uid(), t: 'label', marks: 1, right: n.t, x: n.px === undefined ? n.x : left ? n.x - BW / 2 : n.x + BW / 2, y: n.y }; if (n.px !== undefined) { q.px = Math.round(n.px); q.py = Math.round(n.py); } return q; });
    out.sort(function (a, b) { return a.y - b.y; }).forEach(function (q, i) { var prev = taken.concat(out.slice(0, i)); q.x = Math.round(Math.max(BW / 2 + 8, Math.min(C.W - BW / 2 - 8, q.x))); q.y = Math.round(Math.max(BH / 2 + 6, q.y)); for (var k = 0; k < 40; k++) { var hit = prev.filter(function (p) { return Math.abs(p.x - q.x) < BW + 6 && Math.abs(p.y - q.y) < BH + 6; })[0]; if (!hit) break; q.y = Math.round(hit.y + BH + 6); } });
    var low = Math.max.apply(null, out.map(function (q) { return q.y; }).concat(0)) + BH / 2 + 6 - C.H; if (low > 0) out.forEach(function (q) { q.y = Math.max(BH / 2 + 6, q.y - low); });
    return out;
  }
  function nameable(f) { return f && f.k === 'sci' && f.id !== 'sym' && f.id !== 'molecule' && !!(S.info(f) || {}).names; }
  function diagram(name, w, h) { var f = M.command(name, { c: DARK, w: 4, x: 0, y: 0 }), s = S.size(f), k = Math.min(w / s[0], h / s[1]); f.z *= k; f.x = (C.W - s[0] * k) / 2; f.y = (C.H - s[1] * k) / 2; return f; }

  /* ---------- the desk's maker ---------- */
  var READY = [
    ['fa-tag', 'Label a torch circuit', function (o) { var f = diagram('torch circuit', 1060, 700); o.ink([Object.assign(f, { l: 0 })]); o.asks(fromNames(f, [])); o.notes('Write the name of each part of the circuit.'); }],
    ['fa-tag', 'Label a dry cell', function (o) { var f = diagram('dry cell', 900, 820); o.ink([Object.assign(f, { l: 0 })]); o.asks(fromNames(f, [])); o.notes('Write the name of each part of the dry cell.'); }],
    ['fa-bolt', 'Build a series circuit', function (o) { o.asks([{ id: uid(), t: 'circuit', marks: 4, parts: { Cell: 1, Switch: 1, Lamp: 2 }, layout: 'series' }]); o.notes('Drag the parts onto the board and join them with the Wire tool. Close the switch: the lamps light up when your circuit works.'); }],
    ['fa-bolt', 'Parallel circuit with meters', function (o) { o.asks([{ id: uid(), t: 'circuit', marks: 6, parts: { Battery: 1, Lamp: 2, Ammeter: 1, Voltmeter: 1 }, layout: 'parallel' }, { id: uid(), t: 'work', marks: 2, q: 'One lamp breaks. What happens to the other one, and why?' }]); o.notes('Join the lamps so that each has its own loop.'); }],
    ['fa-shapes', 'Draw a cone and find its volume', function (o) { o.asks([{ id: uid(), t: 'shape', marks: 2, kind: 'Cone', size: '3 x 4 cm' }, { id: uid(), t: 'work', marks: 2, q: 'Show your working for the volume.' }, { id: uid(), t: 'answer', marks: 1, q: 'What is the volume, to 1 decimal place?', right: '37.7 cm\u00b3' }]); o.notes('Draw the cone with the smart pen, then press it to type its radius and height.'); }],
    ['fa-tag', 'Label a plant cell', function (o) { var f = diagram('plant cell', 1240, 800); o.ink([Object.assign(f, { l: 0 })]); o.asks(fromNames(f, [])); o.notes('Write the name of each part of the plant cell.'); }]
  ];
  function make(o) {
    style(); var old = o.value && o.value.pages && o.value.pages.length ? o.value : null, keyP = old && old.kid ? firebase.firestore().collection('boardKeys').doc(old.kid).get().then(function (d) { return d.exists ? d.data().key || {} : old.key || {}; }) : Promise.resolve((old && old.key) || {});
    return keyP.then(function (key) { return new Promise(function (resolve) {
      var task = old ? open(old) : { pages: [{ ink: [], paper: 'plain', notes: '', asks: [] }], check: true, parts: false, lib: false, bank: null }, bank = !!(old && old.bank), focus = '', placing = false, done = false, api, moving = null;
      task.pages.forEach(function (p) { p.asks.forEach(function (q) { if (key[q.id] !== undefined) q.right = key[q.id]; }); });
      function page() { var p = api.pages[api.at()]; if (!p.asks) p.asks = []; return p; }
      function no() { return numbers({ pages: api.pages }); }
      function total() { return api.pages.reduce(function (t, p) { return t + (p.asks || []).reduce(function (a, q) { return a + (q.marks || 0); }, 0); }, 0); }
      function changed() { api.touch(); api.repaint(); }
      function marks(q) { return '<div><label for="m' + q.id + '">Marks</label><input id="m' + q.id + '" type="number" min="0" max="50" step="1" data-q="' + q.id + '" data-k="marks" value="' + q.marks + '"></div>'; }
      function field(q, k, label, ph, area) { var a = ' id="' + k + q.id + '" data-q="' + q.id + '" data-k="' + k + '" maxlength="600" placeholder="' + esc(ph || '') + '"'; return '<label for="' + k + q.id + '">' + label + '</label>' + (area ? '<textarea' + a + ' rows="2">' + esc(q[k] || '') + '</textarea>' : '<input type="text" autocomplete="off"' + a + ' value="' + esc(q[k] || '') + '">'); }
      function card(q, n) {
        var kind = KINDS.filter(function (k) { return k[0] === q.t; })[0], h = '<div class="ibt-q" data-c="' + q.id + '"><header><b>' + n + '</b><span>' + icon(kind[1]) + ' ' + kind[2] + '</span><button type="button" class="ibp-b" data-x="del" data-id="' + q.id + '" title="Remove" aria-label="Remove question ' + n + '">' + icon('fa-trash-can') + '</button></header>';
        if (q.t === 'circuit') {
          h += Object.keys(q.parts).map(function (p) { return '<div class="ibt-p">' + p + '<button type="button" class="ibp-b" data-x="less" data-id="' + q.id + '" data-n="' + p + '" aria-label="Fewer">' + icon('fa-minus') + '</button><span>' + q.parts[p] + '</span><button type="button" class="ibp-b" data-x="more" data-id="' + q.id + '" data-n="' + p + '" aria-label="More">' + icon('fa-plus') + '</button></div>'; }).join('') +
            '<label for="a' + q.id + '">Add a part it must have</label><select id="a' + q.id + '" data-q="' + q.id + '" data-k="add"><option value="">Choose a part</option>' + K.PARTS.filter(function (p) { return !q.parts[p]; }).map(function (p) { return '<option>' + p + '</option>'; }).join('') + '</select>' +
            '<div class="ibt-2"><div><label for="y' + q.id + '">Joined</label><select id="y' + q.id + '" data-q="' + q.id + '" data-k="layout">' + [['', 'Any way that works'], ['series', 'In series'], ['parallel', 'In parallel']].map(function (l) { return '<option value="' + l[0] + '"' + (l[0] === (q.layout || '') ? ' selected' : '') + '>' + l[1] + '</option>'; }).join('') + '</select></div>' + marks(q) + '</div>';
        } else if (q.t === 'shape') h += '<label for="k' + q.id + '">Shape</label><select id="k' + q.id + '" data-q="' + q.id + '" data-k="kind">' + K.SHAPES.map(function (s) { return '<option' + (s === q.kind ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select><div class="ibt-2"><div>' + field(q, 'size', 'Sizes (optional)', q.kind === 'Cone' || q.kind === 'Cylinder' ? 'Radius x height: 3 x 4 cm' : q.kind === 'Frustum' ? '6 x 3 x 8 cm' : q.kind === 'Triangle' ? '3 4 5 cm' : /^(Cuboid)$/.test(q.kind) ? '3 x 6 x 4 cm' : q.kind === 'Rectangle' ? '3 x 6 cm' : '5 cm') + '</div>' + marks(q) + '</div>';
        else h += field(q, 'q', 'Question', q.t === 'work' ? 'Explain why the lamp goes out' : 'What is the volume of the cone?', true) + (q.t === 'answer' ? '<div class="ibt-2"><div>' + field(q, 'right', 'Right answer', '37.7 cm\u00b3') + '</div>' + marks(q) + '</div>' : marks(q));
        return h + '</div>';
      }
      function paint() {
        var p = page(), n = no(), labels = p.asks.filter(function (q) { return q.t === 'label'; }), rest = p.asks.filter(function (q) { return q.t !== 'label'; }), aside = api.aside, top = aside.scrollTop;
        aside.innerHTML = (placing ? '<div class="ibt-tip">' + icon('fa-crosshairs') + '<span>Press the part of the drawing that students must name.</span>' + btn('stop', 'fa-check', 'Done') + '</div>' : '') +
          '<section><h4>Page ' + (api.at() + 1) + '<span>' + total() + ' mark' + (total() === 1 ? '' : 's') + ' in all</span></h4><label for="ibtN" style="margin-top:0">What should students do on this page?</label><textarea id="ibtN" data-k="notes" maxlength="2000" placeholder="Write the instructions">' + esc(p.notes) + '</textarea><p class="soft" style="margin:.4rem 0 0">Whatever you draw on the page stays underneath their work. They cannot move it or rub it out.</p></section>' +
          (!p.ink.length && !p.asks.length ? '<section class="ibt-ready"><h4>Start with a ready one</h4>' + READY.map(function (r, i) { return btn('ready', r[0], r[1], ' data-i="' + i + '"'); }).join('') + '</section>' : '') +
          (labels.length ? '<section><h4>' + icon('fa-tag') + ' Labels<span>Drag a box to move it</span></h4>' + labels.map(function (q) { return '<div class="ibt-l"><b>' + n[q.id] + '</b><input type="text" data-q="' + q.id + '" data-k="right" maxlength="120" autocomplete="off" placeholder="The right word" aria-label="Right word for label ' + n[q.id] + '" value="' + esc(q.right || '') + '"><button type="button" class="ibp-b" data-x="del" data-id="' + q.id + '" title="Remove" aria-label="Remove label ' + n[q.id] + '">' + icon('fa-trash-can') + '</button></div>'; }).join('') + '<p class="soft">1 mark each. More than one right word? Put "or" between them.</p>' + (placing ? '' : btn('place', 'fa-plus', 'Add another label')) + '</section>' : '') +
          (rest.length ? '<section><h4>Questions</h4>' + rest.map(function (q) { return card(q, n[q.id]); }).join('') + '</section>' : '') +
          '<section><h4>Add to this page</h4><div class="ibt-add">' + KINDS.map(function (k) { return btn('add', k[1], k[2], ' data-t="' + k[0] + '"'); }).join('') + '</div></section>' +
          '<section><h4>For the whole board</h4>' + [['check', 'Students can check their own work', 'The board tells them what is right before they hand in. Switch it off for a test.', task.check], ['bank', 'Show a word bank', 'The label words, mixed up, for them to choose from.', bank], ['parts', 'Circuit parts and wires', 'Always there when a page asks for a circuit.', task.parts || hasCircuit()], ['lib', 'Ready-made diagrams, formulas and the question solver', 'The solver works questions out in full, so this is off to begin with.', task.lib]].map(function (s) { return '<label class="sw"><input type="checkbox" data-s="' + s[0] + '"' + (s[3] ? ' checked' : '') + (s[0] === 'parts' && hasCircuit() ? ' disabled' : '') + '><span>' + s[1] + '<small>' + s[2] + '</small></span></label>'; }).join('') + '</section>';
        aside.scrollTop = top;
      }
      function hasCircuit() { return api.pages.some(function (p) { return (p.asks || []).some(function (q) { return q.t === 'circuit'; }); }); }
      function find(id) { return page().asks.filter(function (q) { return q.id === id; })[0]; }
      function add(t) {
        var p = page();
        if (t === 'label') {
          var f = nameable(api.chosen()) ? [api.chosen()] : p.ink.filter(nameable), fresh = f.filter(function (k) { return k.l; });
          if (fresh.length) { var made = []; fresh.forEach(function (k) { made = made.concat(fromNames(k, p.asks.filter(function (q) { return q.t === 'label'; }).concat(made))); }); if (made.length) { p.asks = p.asks.concat(made); api.ink(p.ink.map(function (k) { return fresh.indexOf(k) === -1 ? k : Object.assign({}, k, { l: 0 }); })); paint(); PaisleyUI.toast(made.length + ' names became labels. Remove any you do not want.', 'success'); return; } }
          if (!p.ink.length) PaisleyUI.toast('Draw something first, or press Diagrams and choose one. Then press the part to name.', 'warning');
          placing = true; paint(); api.aside.scrollTop = 0; return;
        }
        var q = { id: uid(), t: t, marks: t === 'circuit' ? 4 : t === 'shape' ? 2 : t === 'work' ? 2 : 1 };
        if (t === 'circuit') { q.parts = { Cell: 1, Lamp: 1 }; q.layout = ''; } if (t === 'shape') { q.kind = 'Cone'; q.size = ''; }
        p.asks.push(q); changed(); paint(); var c = api.aside.querySelector('[data-c="' + q.id + '"]'); c.scrollIntoView({ block: 'nearest' }); var i = c.querySelector('textarea, select, input'); if (i) i.focus();
      }
      function wrong() {
        for (var i = 0; i < api.pages.length; i++) for (var k = 0, A = api.pages[i].asks || []; k < A.length; k++) {
          var q = A[k], n = no()[q.id], t = '';
          if ((q.t === 'label' || q.t === 'answer') && !String(q.right || '').trim()) t = 'Question ' + n + ' needs its right answer.';
          else if ((q.t === 'answer' || q.t === 'work') && !String(q.q || '').trim()) t = 'Question ' + n + ' has no question written yet.';
          else if (q.t === 'circuit' && !Object.keys(q.parts).length) t = 'Question ' + n + ' needs at least one part.';
          else if (q.t === 'shape' && q.size) try { K.model(q); } catch (e) { t = 'Question ' + n + ': ' + e.message; }
          if (t) return [i, t];
        }
        return api.pages.some(function (p) { return p.ink.length || (p.asks || []).length || String(p.notes).trim(); }) ? null : [0, 'This board is still empty. Draw something or add a question.'];
      }
      function use(t) {
        var w = wrong(); if (w) { api.go(w[0]); PaisleyUI.toast(w[1], 'warning'); return; }
        var K2 = {}, list = [], pages = api.pages.map(function (p) { return { ink: JSON.stringify(p.ink), paper: p.paper, notes: String(p.notes || '').trim(), asks: (p.asks || []).map(function (q) { var c = copy(q); if (c.right !== undefined) { K2[q.id] = c.right = String(c.right).trim(); if (q.t === 'label') list.push(c.right.split(/\s+or\s+|\|/i)[0].trim()); } delete c.right; return c; }) }; });
        var v = { enabled: true, v: 1, pages: pages, check: task.check, parts: task.parts || hasCircuit(), lib: task.lib, marks: total() };
        if (bank && list.length) v.bank = list.filter(function (x, i) { return list.indexOf(x) === i; }).sort(function () { return Math.random() - 0.5; });
        if (JSON.stringify(v).length > MAX_TASK) { PaisleyUI.toast('This board is too big to send. Use fewer pages, or less freehand drawing.', 'error'); return; }
        t.disabled = true; var ref = firebase.firestore().collection('boardKeys').doc();
        /* A new answer key each time, so closing the form without saving never changes work that is already set. */
        ref.set({ key: K2, createdBy: firebase.auth().currentUser.uid, createdAt: firebase.firestore.FieldValue.serverTimestamp() }).then(function () { v.kid = ref.id; if (v.check) v.key = K2; done = true; api.close(true); resolve(v); })
          .catch(function (e) { console.error('board key:', e); t.disabled = false; PaisleyUI.toast('This could not be saved. Check your connection and try again.', 'error'); });
      }
      var asked = false;
      P.open({ board: { title: o.title || 'Board for students', subjectId: o.subjectId || '' }, uid: '', onClose: function () { if (!done) resolve(null); }, task: {
        pages: task.pages, quiet: true, sub: 'Making a board for students', name: 'Questions', lib: true, parts: true, kit: false, bar: btn('use', 'fa-check', 'Use this board').replace('"ibp-b"', '"ibp-b go"'),
        ready: function (a) {
          api = a;
          api.aside.addEventListener('input', function (e) { var t = e.target, k = t.dataset.k, q = t.dataset.q && find(t.dataset.q); if (k === 'notes') { page().notes = t.value; return changed(); } if (!q || t.tagName === 'SELECT') return; q[k] = k === 'marks' ? Math.max(0, Math.min(50, Math.round(Number(t.value) || 0))) : t.value; var s = api.aside.querySelector('h4 span'); s.textContent = total() + ' marks in all'; changed(); });
          api.aside.addEventListener('change', function (e) { var t = e.target, k = t.dataset.k, q = t.dataset.q && find(t.dataset.q); if (t.dataset.s) { if (t.dataset.s === 'bank') bank = t.checked; else task[t.dataset.s] = t.checked; return changed(); } if (!q || t.tagName !== 'SELECT') return; if (k === 'add') { if (t.value) q.parts[t.value] = 1; } else q[k] = t.value; changed(); paint(); });
          api.aside.addEventListener('focusin', function (e) { focus = e.target.dataset.q || ''; api.repaint(); });
        },
        show: function () { placing = false; paint(); }, taken: function (i) { return rects(api.pages[i].asks); },
        over: function (x, i) { boxes(x, api.pages[i].asks, no(), function (q) { return q.right || ''; }, null, focus); },
        tap: function (q, i, tool, e) {
          var p = page(), k;
          if (placing) { var left = q[0] < C.W / 2, bx = Math.max(BW / 2 + 8, Math.min(C.W - BW / 2 - 8, q[0] + (left ? -1 : 1) * 250)), a = { id: uid(), t: 'label', marks: 1, right: '', px: Math.round(q[0]), py: Math.round(q[1]), x: Math.round(bx), y: Math.round(Math.max(BH, Math.min(C.H - BH, q[1]))) }; for (k = 0; k < 20 && p.asks.some(function (b) { return b.t === 'label' && Math.abs(b.x - a.x) < BW + 6 && Math.abs(b.y - a.y) < BH + 6; }); k++) a.y = a.y + BH + 6 > C.H - BH ? BH : a.y + BH + 6; p.asks.push(a); changed(); paint(); var inp = api.aside.querySelector('[data-q="' + a.id + '"]'); setTimeout(function () { inp.focus(); inp.scrollIntoView({ block: 'nearest' }); }, 0); return true; }
          var dot = p.asks.filter(function (b) { return b.t === 'label' && b.px !== undefined && Math.hypot(b.px - q[0], b.py - q[1]) < 16; })[0], hit = hitBox(p.asks, q) || (tool === 'pick' && dot); if (!hit) return false;
          var from = hit === dot && !hitBox(p.asks, q) ? 'p' : 'b', dx = (from === 'p' ? hit.px : hit.x) - q[0], dy = (from === 'p' ? hit.py : hit.y) - q[1], mv = function (ev) { if (ev.pointerId !== e.pointerId) return; var z = api.point(ev), X = Math.round(z[0] + dx), Y = Math.round(z[1] + dy); if (from === 'p') { hit.px = X; hit.py = Y; } else { hit.x = Math.max(BW / 2, Math.min(C.W - BW / 2, X)); hit.y = Math.max(BH / 2, Math.min(C.H - BH / 2, Y)); } moving = true; api.repaint(); }, end = function (ev) { if (ev.pointerId !== e.pointerId) return; window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', end); if (moving) changed(); moving = null; var i2 = api.aside.querySelector('input[data-q="' + hit.id + '"]'); if (i2) { i2.focus(); i2.scrollIntoView({ block: 'nearest' }); } };
          window.addEventListener('pointermove', mv); window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end); return true;
        },
        leave: function () { return done || asked || !(old || api.pages.some(function (p) { return p.ink.length || (p.asks || []).length; })) || !api.dirty() ? null : PaisleyUI.confirm('Leave without using this board? What you made here will be lost.', { title: 'Leave the board', confirmLabel: 'Leave', danger: true }).then(function (y) { asked = y; return y; }); },
        press: function (a, t) {
          var q = t.dataset.id && find(t.dataset.id), p = page();
          if (a === 'use') return use(t); if (a === 'add') return add(t.dataset.t); if (a === 'place') { placing = true; paint(); api.aside.scrollTop = 0; return; } if (a === 'stop') { placing = false; return paint(); }
          if (a === 'del' && q) { p.asks = p.asks.filter(function (k) { return k !== q; }); changed(); return paint(); }
          if (a === 'less') { if (--q.parts[t.dataset.n] < 1) delete q.parts[t.dataset.n]; changed(); return paint(); } if (a === 'more') { q.parts[t.dataset.n] = Math.min(9, q.parts[t.dataset.n] + 1); changed(); return paint(); }
          if (a === 'ready') { READY[Number(t.dataset.i)][2]({ ink: function (l) { api.ink(l); }, asks: function (l) { p.asks = l; }, notes: function (n) { if (!p.notes) p.notes = n; } }); changed(); paint(); }
        }
      } });
    }); });
  }

  /* ---------- the student's board, and the same board for whoever marks it ---------- */
  function begin(o, ro) {
    style(); var task = open(o.task), w = readWork(o.board), key = o.key || task.key, no = numbers(task), state = {}, results = null, focus = '', api, timer = 0, last = null;
    var pages = task.pages.map(function (p, i) { return { base: p.ink, asks: p.asks, notes: p.notes, paper: w.pages[i] ? w.pages[i].paper : p.paper, ink: w.pages[i] ? w.pages[i].ink : [] }; }).concat(w.pages.slice(task.pages.length).map(function (p) { return { ink: p.ink, paper: p.paper, asks: [], notes: '' }; }));
    var all = [].concat.apply([], task.pages.map(function (p) { return p.asks; }));
    function text(list) { return JSON.stringify({ v: 1, pages: (list || pages).map(function (p) { return { ink: p.ink, paper: p.paper }; }), say: w.say }); }
    function marked() { return K.mark(task, api ? api.pages : pages, w.say, key); }
    function got(id) { return results && results.asks.filter(function (r) { return r.id === id; })[0]; }
    function verdict(st, extra) { var s = SAYS[st]; return '<div class="ibt-s" style="color:' + s[1] + '">' + icon(s[0]) + ' ' + s[2] + (extra || '') + '</div>'; }
    function checklist(r) { return '<ul class="ibt-c">' + r.list.map(function (l) { return '<li style="color:' + (l.ok ? GREEN : 'inherit') + '">' + icon(l.ok ? 'fa-circle-check' : 'fa-circle') + '<span>' + esc(l.text) + '</span></li>'; }).join('') + '</ul>'; }
    function ready() { return all.filter(function (q) { var r = last && last.asks.filter(function (k) { return k.id === q.id; })[0]; return q.t === 'circuit' || q.t === 'shape' ? r && r.list.some(function (l) { return l.ok; }) : (w.say[q.id] || '').trim() || (q.t === 'work' && r && (api.pages[r.page] || { ink: [] }).ink.some(function (k) { return !k.k; })); }).length; }
    function mk(n) { return '<em>' + n + ' mark' + (n === 1 ? '' : 's') + '</em>'; }
    function paint() {
      var i = api.at(), p = api.pages[i], A = p.asks || [], labels = A.filter(function (q) { return q.t === 'label'; }), rest = A.filter(function (q) { return q.t !== 'label'; }), top = api.aside.scrollTop, h = '';
      last = marked(); if (ro) results = last; results && results.asks.forEach(function (r) { state[r.id] = ro || state[r.id] !== undefined ? r.state : undefined; });
      if (ro) h += '<section>' + (o.key ? '<div class="ibt-score">' + last.got + ' out of ' + last.of + '</div>' : '') + '<p class="soft">' + (o.key ? 'Checked automatically' + (last.yours ? '. ' + last.yours + ' mark' + (last.yours === 1 ? ' is' : 's are') + ' for you to give.' : '. Change it if you disagree.') : 'This is the work as it was handed in.') + '</p>' + (o.onMark ? btn('mark', 'fa-pen-nib', 'Mark it').replace('"ibp-b"', '"ibp-b go"') : '') + '</section>';
      else h += '<section><h4>' + (all.length ? 'Page ' + (i + 1) : 'Your board') + (all.length ? '<span data-n></span>' : '') + '</h4>' + (p.notes ? '<p style="white-space:pre-line;font-weight:600">' + esc(p.notes) + '</p>' : '<p class="soft">' + (p.base ? 'Work on the board. Everything saves by itself.' : 'This page is yours for extra working.') + '</p>') + '</section>';
      if (!ro && task.bank && labels.length) h += '<section><h4>Word bank</h4><div class="ibt-bank">' + task.bank.map(function (b, k) { return '<button type="button" class="ibp-b" data-x="word" data-i="' + k + '">' + esc(b) + '</button>'; }).join('') + '</div></section>';
      if (labels.length) h += '<section><h4>' + icon('fa-tag') + ' Name each part</h4>' + labels.map(function (q) { var r = got(q.id), st = state[q.id], s = st && SAYS[st]; return '<div class="ibt-l" style="flex-wrap:wrap"><b>' + no[q.id] + '</b>' + (ro ? '<span style="flex:1;font-weight:700">' + (esc(w.say[q.id]) || '<span class="soft">Left empty</span>') + '</span>' : '<input type="text" data-q="' + q.id + '" maxlength="120" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Label ' + no[q.id] + '" value="' + esc(w.say[q.id] || '') + '" style="flex:1;width:auto">') + '<i class="' + (s && s[0] === 'fa-circle' ? 'far ' : 'fas ') + (s ? s[0] : '') + '" data-i="' + q.id + '" title="' + (s ? s[2] : '') + '" style="color:' + (s ? s[1] : '') + '"></i>' + (ro && r && r.right && r.state !== 'right' ? '<small class="soft" style="padding-left:2.1rem">Right answer: ' + esc(r.right) + '</small>' : '') + '</div>'; }).join('') + '</section>';
      if (rest.length) h += '<section>' + rest.map(function (q) {
        var r = got(q.id) || last.asks.filter(function (k) { return k.id === q.id; })[0], live = q.t === 'circuit' || q.t === 'shape', t = '<div class="ibt-q" data-c="' + q.id + '"><header><b>' + no[q.id] + '</b><span>' + esc(said(q)) + '</span>' + mk(q.marks) + '</header>';
        if (live) t += '<div data-live="' + q.id + '">' + ((ro && o.key) || task.check ? checklist(r) : '') + '</div>';
        else if (ro) t += '<p style="margin:.5rem 0 0;white-space:pre-line">' + (esc(w.say[q.id]) || '<span class="soft">' + (q.t === 'work' ? 'Nothing typed. Look on the board.' : 'Left empty') + '</span>') + '</p>' + (q.t === 'answer' ? verdict(r.state, r.right && r.state !== 'right' ? '. Right answer: ' + esc(r.right) : '') : '');
        else t += (q.t === 'answer' ? '<input type="text" data-q="' + q.id + '" maxlength="300" autocomplete="off" aria-label="Your answer" placeholder="Your answer" value="' + esc(w.say[q.id] || '') + '" style="margin-top:.5rem">' : '<textarea data-q="' + q.id + '" maxlength="4000" aria-label="Your working" placeholder="Work on the board, or type here" style="margin-top:.5rem">' + esc(w.say[q.id] || '') + '</textarea>') + '<div data-v="' + q.id + '">' + (state[q.id] && q.t === 'answer' ? verdict(state[q.id]) : '') + '</div>';
        return t + '</div>';
      }).join('') + '</section>';
      if (!ro) h += '<section><p class="soft" style="margin:0">' + (A.some(function (q) { return q.t === 'circuit'; }) ? 'Circuit parts: drag them onto the board, or draw them with the smart pen. Join them with Wire. ' : '') + 'Smart pen: draw a rough shape and it becomes perfect.</p></section>';
      api.aside.innerHTML = h; api.aside.scrollTop = top; tally();
    }
    function tally() { var n = api.aside.querySelector('[data-n]'); if (n) n.textContent = ready() + ' of ' + all.length + ' done'; var used = Object.keys(w.say).map(function (k) { return w.say[k].trim().toLowerCase(); }); api.aside.querySelectorAll('.ibt-bank .ibp-b').forEach(function (b) { b.classList.toggle('used', used.indexOf(b.textContent.trim().toLowerCase()) !== -1); }); }
    /* The circuits and shapes are checked again a moment after each change. */
    function live() { clearTimeout(timer); timer = setTimeout(function () { if (!api || !api.root.isConnected) return; last = marked(); if (task.check) last.asks.forEach(function (r) { var d = api.aside.querySelector('[data-live="' + r.id + '"]'); if (d) d.innerHTML = checklist(r); }); tally(); }, 350); }
    function check() {
      results = marked(); all.forEach(function (q) { if (q.t !== 'work') state[q.id] = results.asks.filter(function (r) { return r.id === q.id; })[0].state; }); paint(); api.repaint();
      var A = results.asks.filter(function (r) { return r.state !== 'yours'; }), good = A.filter(function (r) { return r.state === 'right'; }).length, bad = A.filter(function (r) { return r.state !== 'right'; })[0];
      if (!A.length) return PaisleyUI.toast('Your tutor marks this one. Hand it in when you are ready.', 'success');
      PaisleyUI.toast(bad ? good + ' of ' + A.length + ' right. Look at question ' + no[bad.id] + ' next.' : 'Everything is right. Well done, you can hand it in.', bad ? 'warning' : 'success'); if (bad && bad.page !== api.at() && !A.some(function (r) { return r.page === api.at() && r.state !== 'right'; })) api.go(bad.page);
    }
    function write(id, v) { w.say[id] = v; if (state[id] !== undefined) { state[id] = undefined; var i = api.aside.querySelector('[data-i="' + id + '"]'), d = api.aside.querySelector('[data-v="' + id + '"]'); if (i) i.className = 'fas'; if (d) d.innerHTML = ''; } api.touch(); api.repaint(); }
    return P.open({ board: { title: o.title || 'iBoard', subjectId: o.subjectId || '' }, uid: '', readOnly: ro, onClose: function () { clearTimeout(timer); if (o.closed) o.closed(api ? text(api.pages) : null); }, task: {
      pages: pages, quiet: !!o.preview, sub: o.who || (o.preview ? 'Trying it as a student. Nothing is saved.' : ''), name: ro ? 'Answers' : 'Questions', lib: task.lib, parts: task.parts, kit: !ro && !!(task.pages[0] || { asks: [] }).asks.some(function (q) { return q.t === 'circuit'; }),
      bar: ro ? '' : (task.check && all.length ? btn('check', 'fa-list-check', 'Check my work') : '') + btn('hand', o.preview ? 'fa-check' : 'fa-paper-plane', o.preview ? 'Done' : 'Hand in').replace('"ibp-b"', '"ibp-b go"'),
      ready: function (a) {
        api = a;
        api.aside.addEventListener('input', function (e) { if (e.target.dataset.q) write(e.target.dataset.q, e.target.value); });
        api.aside.addEventListener('focusin', function (e) { focus = e.target.dataset.q || focus; api.aside.querySelectorAll('.ibt-q').forEach(function (c) { c.classList.toggle('on', c.dataset.c === focus); }); api.repaint(); });
      },
      show: function (i) { focus = ''; paint(); if (!ro && task.parts) api.kit((api.pages[i].asks || []).some(function (q) { return q.t === 'circuit'; })); }, taken: function (i) { return rects(api.pages[i].asks); },
      over: function (x, i) { boxes(x, api.pages[i].asks, no, function (q) { return w.say[q.id] || ''; }, state, focus); },
      tap: function (q, i) { var h = hitBox(api.pages[i].asks, q); if (!h || ro) return false; if (api.aside.hidden) { api.aside.hidden = false; } focus = h.id; var n = api.aside.querySelector('[data-q="' + h.id + '"]'); setTimeout(function () { n.focus(); n.scrollIntoView({ block: 'nearest' }); }, 0); return true; },
      touch: function (list) { live(); if (o.hold) o.hold(text(list)); },
      save: function (list) { var t = text(list); if (t.length > MAX_WORK) return Promise.reject(new Error('too big')); return o.save ? o.save(t) : undefined; },
      press: function (a, t) {
        if (a === 'check') return check(); if (a === 'mark') { api.close(true); return o.onMark(); }
        if (a === 'word') { var word = task.bank[Number(t.dataset.i)], L = (api.pages[api.at()].asks || []).filter(function (q) { return q.t === 'label'; }), q = L.filter(function (k) { return k.id === focus; })[0] || L.filter(function (k) { return !(w.say[k.id] || '').trim(); })[0]; if (!q) return; write(q.id, word); var n = api.aside.querySelector('[data-q="' + q.id + '"]'); n.value = word; tally(); var next = L.filter(function (k) { return !(w.say[k.id] || '').trim(); })[0]; focus = next ? next.id : ''; api.repaint(); return; }
        if (a === 'hand') {
          if (o.preview) return api.close(true); var left = all.length - ready(), size = text(api.pages).length;
          if (size > MAX_WORK) return PaisleyUI.toast('Your board is too big to hand in. Rub out some of the freehand drawing.', 'error');
          PaisleyUI.confirm(left ? left + ' question' + (left === 1 ? ' is' : 's are') + ' not done yet. Hand it in anyway?' : 'Hand in your board now?', { title: 'Hand in', confirmLabel: 'Hand in' }).then(function (y) { if (!y) return; api.save().then(function () { var v = text(api.pages); api.close(true); o.hand(v); }); });
        }
      }
    } });
  }
  function figure(o) {
    style(); return new Promise(function (resolve) { var done = false, api;
      P.open({ board: { title: o.title || 'iBoard', subjectId: o.subjectId || '' }, uid: '', onClose: function () { if (!done) resolve(null); }, task: { pages: [{ ink: [], paper: 'plain', notes: '' }], quiet: true, sub: o.sub || '', name: 'Help', shy: true, lib: true, parts: true, bar: btn('use', 'fa-check', o.use || 'Use this').replace('"ibp-b"', '"ibp-b go"'),
        ready: function (a) { api = a; api.aside.innerHTML = '<section><p>Draw with the pens, press Diagrams for ready-made ones, or type something like <b>cone 3 x 4 cm</b>.</p></section>'; },
        press: function () { var p = api.pages.filter(function (k) { return k.ink.length; }).map(function (k) { return { ink: k.ink, paper: k.paper }; }); if (!p.length) return PaisleyUI.toast('Draw something first.', 'warning'); done = true; api.close(true); resolve(p); } } }); });
  }
  /* One page as a picture: the desk's drawing, the student's work, the labels filled in. */
  function picture(tool, board, i, w, res) {
    var task = tool.pages && tool.pages[0] && typeof tool.pages[0].ink === 'string' ? open(tool) : tool, work = readWork(board), p = task.pages[i], m = work.pages[i], st = {}; if (res) res.asks.forEach(function (r) { st[r.id] = r.state; });
    return P.picture(((p && p.ink) || []).concat((m && m.ink) || []), m ? m.paper : p ? p.paper : 'plain', w, function (x) { boxes(x, p && p.asks, numbers(task), function (q) { return work.say[q.id] || ''; }, st, ''); });
  }
  return { make: make, work: function (o) { return begin(o, false); }, look: function (o) { return begin(o, true); }, figure: figure, picture: picture, open: open, readWork: readWork, started: started, said: said, numbers: numbers, MAX_WORK: MAX_WORK };
})();
