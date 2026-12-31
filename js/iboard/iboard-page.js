/* Paisley iBoard: the full-screen page a board opens into. Pens, maths figures, eraser, pages and notes.
   The smart pen turns a rough drawing into the perfect figure after a short pause; undo gives the drawing back.

     IBoardPage.open({ board, uid, readOnly, onClose, task, plan })  -> { board, close(force) }
     IBoardPage.picture(ink, paper, width, over)  -> a canvas with the page on it
     IBoardPage.things(tab, colour)  -> every diagram, shape and molecule on one shelf: [{ name, of: the diagram it is one of, words, tab, group, make() }]
     IBoardPage.thumb(canvas, figure, running)  -> paints one figure to fill a canvas

   plan (js/iboard/iboard-plan.js) puts a lesson plan beside the board: its panel, and what it does when a page shows.

   task (js/iboard/iboard-task.js) puts the same page to work in homework: its pages are given and saved by
   the caller, base ink lies locked under what is drawn, and its questions take the place of the notes.

   Saving: a page saves 1.5 seconds after the last change, in a transaction that checks the page's
   `rev`. Every change is also kept on this device until the server has it. Nothing is ever written
   over: if a page was changed somewhere else meanwhile, this window's version becomes a new page. */
var IBoardPage = (function () {
  'use strict';
  var C = IBoardCore, M = IBoardMaths, D = IBoardDraw, K = IBoardCheck, W = C.W, H = C.H, MAX_PAGES = 50;
  var COLOURS = [['#263331', 'Black'], ['#2F6FDE', 'Blue'], ['#E74C3C', 'Red'], ['#1d8b57', 'Green'], ['#7B4FD6', 'Purple'], ['#F08C2E', 'Orange']];
  var PAPERS = [['plain', 'Plain'], ['grid', 'Squares'], ['lines', 'Lines']];
  function db() { return firebase.firestore(); }
  function stamp() { return firebase.firestore.FieldValue.serverTimestamp(); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  var CSS = '.ibp{position:fixed;inset:0;z-index:9000;background:var(--sage,#E5F2EF);display:flex;flex-direction:column;font-family:var(--font);color:var(--ink)}' +
    '.ibp-bar{display:flex;align-items:center;gap:.45rem;padding:.55rem .8rem;background:var(--surface,#fff);border-bottom:1px solid var(--line);flex-wrap:wrap}.ibp-bar .sp{flex:1}.ibp-t{min-width:0;margin:0 .4rem}.ibp-t b{display:block;font-size:.92rem;max-width:44vw;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ibp-t span{font-size:.72rem;color:var(--muted);font-weight:600}' +
    '.ibp button{font-family:inherit}.ibp-b{min-width:38px;height:38px;border-radius:9px;border:1px solid var(--line);background:var(--surface,#fff);color:var(--ink);cursor:pointer;font-size:.85rem;font-weight:700;padding:0 .6rem;display:inline-flex;align-items:center;justify-content:center;gap:.4rem}.ibp-b:hover{border-color:var(--brand)}.ibp-b[aria-pressed=true]{background:var(--brand-deep);border-color:var(--brand-deep);color:#fff}.ibp-b:disabled{opacity:.4;cursor:not-allowed}' +
    '.ibp-b:focus-visible,.ibp-c:focus-visible{outline:2px solid var(--brand);outline-offset:2px}.ibp-c{width:28px;height:28px;border-radius:50%;border:3px solid var(--surface,#fff);box-shadow:0 0 0 1px var(--line);cursor:pointer;padding:0}.ibp-c[aria-pressed=true]{box-shadow:0 0 0 2.5px var(--brand-deep)}.ibp-sep{width:1px;height:24px;background:var(--line);margin:0 .2rem}' +
    '.ibp-main{flex:1;display:flex;min-height:0}.ibp-stage{flex:1;min-width:0;display:grid;place-items:center;padding:6px;overflow:hidden;position:relative}.ibp canvas{background:#fff;border-radius:8px;box-shadow:0 10px 34px rgba(36,95,90,.16);touch-action:none;display:block}.ibp canvas.draw{cursor:crosshair}.ibp canvas.pick{cursor:default}.ibp canvas.hand{cursor:grab}.ibp canvas.hand:active{cursor:grabbing}.ibp-has{position:relative}.ibp-has::after{content:"";position:absolute;top:5px;right:5px;width:8px;height:8px;border-radius:50%;background:#F08C2E}.ibp-pc{min-width:58px}' +
    '.ibp-head,.ibp-tools{flex-wrap:nowrap}.ibp-t{flex:1}.ibp-t .sub{margin-right:.6rem}.ibp-pages{display:flex;align-items:center;gap:.1rem;border:1px solid var(--line);border-radius:9px}.ibp-pages .ibp-b{border:0;min-width:32px;height:36px;background:none}.ibp-pages span{font-size:.8rem;font-weight:700;min-width:2.6em;text-align:center;white-space:nowrap}.ibp-tools .ibp-b:not(.ibp-add):not([aria-pressed=true]),.ibp-head>.ibp-b[data-p]:not([aria-pressed=true]),.ibp-head>[data-menu]{border-color:transparent;background:none}.ibp-tools .ibp-b:not(:disabled):hover,.ibp-head>.ibp-b[data-p]:not([aria-pressed=true]):hover,.ibp-head>[data-menu]:hover{background:var(--paper)}.ibp-tools .ibp-b[aria-pressed=true]:hover{background:var(--brand-deep)}.ibp .ibp-b[data-menu][aria-expanded=true]{background:var(--sage,#E5F2EF);border-color:var(--brand)}.ibp-dot{border-radius:50%;box-shadow:0 0 0 2px var(--surface,#fff),0 0 0 3px var(--line)}' +
    '.ibp-pop{position:fixed;z-index:6;width:238px;box-sizing:border-box;overflow:auto;padding:.5rem;background:var(--surface,#fff);border:1px solid var(--line);border-radius:12px;box-shadow:0 12px 34px rgba(36,95,90,.2)}.ibp-pop[hidden]{display:none}.ibp-pop h5{margin:.35rem .4rem .4rem;font-size:.74rem;font-weight:700;color:var(--muted)}.ibp-pop hr{border:0;border-top:1px solid var(--line);margin:.5rem .2rem}.ibp-pop .row{display:flex;justify-content:space-between;padding:.1rem .4rem .5rem}.ibp-i{display:flex;align-items:center;gap:.7rem;width:100%;min-height:40px;padding:.4rem .6rem;border:0;border-radius:8px;background:none;color:var(--ink);font-size:.86rem;font-weight:700;text-align:left;cursor:pointer}.ibp-i:hover,.ibp-i:focus-visible{background:var(--paper);outline:none}.ibp-i:focus-visible{outline:2px solid var(--brand)}.ibp-i i{width:20px;text-align:center;color:var(--brand-deep)}.ibp-i small{display:block;font-size:.74rem;font-weight:600;color:var(--muted)}.ibp-i[aria-pressed=true]{background:var(--sage,#E5F2EF)}.ibp-i:disabled{opacity:.4;cursor:not-allowed}.ibp-i.red,.ibp-i.red i{color:#b8362a}.ibp-i.ph,.ibp:not(.full) .ibp-i.big{display:none}' +
    '.ibp-seg{display:flex;border:1px solid var(--line);border-radius:9px;overflow:hidden;background:var(--surface,#fff)}.ibp-seg button{flex:1;height:36px;border:0;border-left:1px solid var(--line);background:none;color:var(--ink);font-size:.82rem;font-weight:700;padding:0 .7rem;cursor:pointer;white-space:nowrap}.ibp-seg button:first-child{border-left:0}.ibp-seg button:hover{background:var(--paper)}.ibp-seg button[aria-pressed=true]{background:var(--brand-deep);color:#fff}.ibp-seg button:focus-visible{outline:2px solid var(--brand);outline-offset:-2px}.ibp-look{display:flex;flex:1;gap:.4rem;justify-content:flex-end;min-width:0}.ibp-look select{height:38px;max-width:190px;border:1px solid var(--line);border-radius:9px;padding:0 .5rem;font:600 .85rem var(--font);color:var(--ink);background:var(--surface,#fff)}.ibp-fit{position:absolute;right:10px;bottom:10px;z-index:1}.ibp-fit[hidden]{display:none}' +
    '.ibp.full .ibp-bar{padding:.28rem .5rem;gap:.3rem}.ibp.full .ibp-t>b,.ibp.full .ibp-t .sub{display:none}.ibp.full .ibp-b{height:34px;min-width:34px}.ibp.full .ibp-stage{padding:0}.ibp.full canvas{border-radius:0}.ibp.bare .ibp-bar{display:none}.ibp-back{position:absolute;right:10px;top:10px;z-index:4;opacity:.85}.ibp:not(.bare) .ibp-back{display:none}' +
    '.ibp-in{display:flex;gap:.4rem;margin:0}.ibp-in[data-make]{flex:1 1 230px;max-width:760px}.ibp-in[data-make] input{flex:1;width:auto}.ibp-in input{width:210px;height:38px;border:1px solid var(--line);border-radius:9px;padding:0 .7rem;font:600 .85rem var(--font);color:var(--ink);background:var(--surface,#fff);min-width:0}.ibp-in input:focus{outline:2px solid var(--brand);outline-offset:1px}' +
    '.ibp-fig{position:absolute;left:50%;bottom:12px;transform:translateX(-50%);display:flex;flex-wrap:wrap;align-items:center;gap:.4rem;padding:.5rem .6rem;background:var(--surface,#fff);border:1px solid var(--line);border-radius:12px;box-shadow:0 8px 26px rgba(36,95,90,.2);width:max-content;max-width:calc(100% - 16px);z-index:2}.ibp-fig.up{bottom:auto;top:12px}.ibp-fig[hidden]{display:none}.ibp-fig>b{font-size:.85rem;padding:0 .3rem}.ibp-fig .ibp-in input{width:200px}.ibp-fig p{flex-basis:100%;margin:0;padding:0 .3rem;font-size:.78rem;font-weight:700;color:#b8362a}.ibp-fig p:empty{display:none}' +
    '.ibp-ask{position:absolute;z-index:2;padding:.5rem .6rem .6rem;background:var(--surface,#fff);border:1px solid var(--line);border-radius:12px;box-shadow:0 8px 26px rgba(36,95,90,.2);width:max-content;max-width:calc(100% - 16px);box-sizing:border-box}.ibp-ask[hidden]{display:none}.ibp-ask header{display:flex;align-items:center;justify-content:space-between;gap:1rem;font-size:.82rem;font-weight:800;padding-left:.2rem;margin-bottom:.35rem}.ibp-ask .x{min-width:30px;height:30px;border:0;color:var(--muted);padding:0}.ibp-ask div{display:flex;flex-wrap:wrap;gap:.4rem}.ibp-ask .o{width:92px;padding:.35rem .3rem .45rem;border:1px solid var(--line);border-radius:9px;background:var(--surface,#fff);color:var(--ink);cursor:pointer;font-size:.74rem;font-weight:700;line-height:1.2}.ibp-ask .o:hover,.ibp-ask .o:focus-visible{border-color:var(--brand);background:var(--paper);outline:none}.ibp-ask canvas{display:block;margin:0 auto .25rem;background:none;box-shadow:none;border-radius:0;width:76px;height:54px}' +
    '.ibp-lib{position:absolute;inset:0;z-index:3;background:var(--surface,#fff);display:flex;flex-direction:column}.ibp-lib[hidden]{display:none}.ibp-tabs{display:flex;flex-wrap:wrap;gap:.4rem;padding:.7rem .9rem;border-bottom:1px solid var(--line)}.ibp-tabs .sp{flex:1}.ibp-grid>*{min-width:0}.ibp-grid{flex:1;overflow:auto;display:grid;grid-template-columns:repeat(auto-fill,minmax(165px,1fr));gap:.7rem;padding:.9rem;align-content:start}' +
    '.ibp-card{border:1px solid var(--line);border-radius:12px;background:var(--surface,#fff);padding:.5rem .5rem .65rem;cursor:pointer;color:var(--ink);font-size:.82rem;font-weight:700}.ibp-card:hover,.ibp-card:focus-visible{border-color:var(--brand);outline:none;background:var(--paper)}.ibp-grid h4{grid-column:1/-1;margin:.5rem 0 0;font-size:.95rem;font-weight:800}.ibp-grid>p{grid-column:1/-1;margin:.3rem 0;color:var(--muted);font-weight:600;font-size:.86rem}.ibp-card small{display:block;margin-top:.25rem;color:var(--muted);font-weight:600;font-size:.78rem}.ibp-card.calc{text-align:left;padding:.75rem .85rem}.ibp-card.law{grid-column:span 2;display:flex;flex-direction:column;gap:.3rem;padding:.8rem .9rem;cursor:default}.ibp-card.law:hover{background:var(--surface,#fff)}.ibp-card.law span{color:var(--muted);font-size:.8rem}.ibp-card.law b{font-size:1.12rem;line-height:1.45;font-weight:800;color:var(--brand-deep);overflow-wrap:anywhere}.ibp-card.law small{margin:0}.ibp-card.law p{display:flex;flex-wrap:wrap;gap:.4rem;margin:auto 0 0;padding-top:.35rem}.ibp-card.law .ibp-b{height:32px;font-size:.78rem}.ibp-find{width:200px;height:38px;border:1px solid var(--line);border-radius:9px;padding:0 .7rem;font:600 .85rem var(--font);color:var(--ink);background:var(--surface,#fff)}.ibp-find:focus,.ibp-calc input:focus{outline:2px solid var(--brand);outline-offset:1px}' +
    '.ibp-calc{grid-column:1/-1;display:grid;grid-template-columns:minmax(240px,340px) 1fr;gap:1.2rem;align-items:start;margin:0}.ibp-calc h4{margin:0}.ibp-calc label{display:block;font-size:.8rem;font-weight:700;margin:.55rem 0 .2rem}.ibp-calc input{width:100%;height:40px;border:1px solid var(--line);border-radius:9px;padding:0 .7rem;font:600 .92rem var(--font);color:var(--ink);background:var(--surface,#fff);box-sizing:border-box}.ibp-calc .go{display:flex;flex-wrap:wrap;gap:.4rem;margin-top:.8rem}.ibp-out{background:var(--paper);border:1px solid var(--line);border-radius:12px;padding:1rem 1.2rem;font-size:1.15rem;line-height:1.75;font-weight:600;min-height:160px;overflow-wrap:anywhere}.ibp-out.bad{color:var(--muted);font-size:.92rem}.ibp-out div:last-child:not(:first-child){color:#1d8b57;font-weight:800}@media(max-width:760px){.ibp-calc{grid-template-columns:1fr}.ibp-find{flex:1;width:auto;min-width:120px}}.ibp .ibp-card canvas{width:100%;box-shadow:none;border-radius:6px;margin-bottom:.4rem;touch-action:auto;background:transparent}' +
    '.ibp-notes{width:310px;background:var(--surface,#fff);border-left:1px solid var(--line);display:flex;flex-direction:column;padding:1rem;gap:.6rem}.ibp-notes[hidden]{display:none}.ibp-notes label{font-weight:800;font-size:.85rem}.ibp-notes textarea{flex:1;resize:none;border:1.5px solid var(--line);border-radius:10px;padding:.8rem;font:500 .9rem/1.6 var(--font);color:var(--ink);background:var(--paper)}.ibp-notes textarea:focus{outline:none;border-color:var(--brand)}' +
    'body:has(.ibp) .pui-toasts{top:auto;right:auto;left:1rem;bottom:1rem}body:has(.ibp) .pui-toast:not(.in){transform:translateY(200%)}' +
    '.ibp-kit{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:thin;padding:.4rem .8rem;gap:.4rem}.ibp-kit[hidden]{display:none}.ibp-kit .x{position:sticky;right:0;margin-left:auto}.ibp-kit .k{flex:none;height:46px;padding:.2rem .55rem .2rem .3rem;gap:.35rem;font-size:.78rem;touch-action:pan-x;cursor:grab}.ibp .ibp-kit canvas{width:52px;height:36px;box-shadow:none;border-radius:0;background:none;pointer-events:none;touch-action:auto}.ibp-ghost{position:fixed;z-index:9;pointer-events:none;transform:translate(-50%,-50%)}.ibp canvas.ibp-ghost{background:none;box-shadow:none}.ibp-bar.ibp-kit .ibp-b{white-space:nowrap;flex:none;width:auto}.ibp.full .ibp-kit .k{height:40px}.ibp-save{font-size:.76rem;font-weight:700;color:var(--muted)}.ibp-save.bad{color:#b8362a}.ibp-load{font-weight:700;color:var(--muted)}' +
    '@media(max-width:760px){.ibp-head{flex-wrap:wrap}.ibp-head>[data-x]{order:2;flex:1 0 40%;white-space:nowrap}.ibp-bar{padding:.4rem .5rem;gap:.25rem}.ibp-t{margin:0 .2rem;flex:1 1 60px}.ibp-t .sub,.ibp-tools .ibp-sep,.ibp [data-wide],.ibp-add .w{display:none}.ibp-t .ibp-save{display:block}.ibp-i.ph{display:flex}.ibp-tools{flex-wrap:wrap}.ibp-tools>.ibp-b{flex:1 1 0;padding:0}.ibp-tabs{padding:.5rem}.ibp-seg{flex:1 1 100%}.ibp-seg button{padding:0 .3rem;font-size:.78rem}.ibp-look{flex:1 1 100%}.ibp-look select{max-width:44%;min-width:0}.ibp-main{flex-direction:column}.ibp-stage{place-items:start center}.ibp-fig,.ibp-fig.up{top:auto;bottom:8px}.ibp-notes{width:auto;height:34vh;border-left:0;border-top:1px solid var(--line)}.ibp-b{min-width:36px;padding:0 .45rem}.ibp-b .w{display:none}.ibp-in{flex:1 1 100%}.ibp-in input,.ibp-fig .ibp-in input{flex:1;width:auto}}';

  var S = IBoardScience, SHAPES = ['3 x 6 x 4 cm', 'cube 4 cm', 'cylinder 3 x 8 cm', 'cone 3 x 4 cm', 'frustum 6 x 3 x 8 cm', 'sphere 5 cm', 'rectangle 3 x 6', 'square 4', 'circle 5 cm', 'triangle 3 4 5', 'y = x^2 - 2x - 3', 'y = 2x + 1', 'x^2 + y^2 = 25', 'y = x^2 - 4x + 3; y = x - 1', 'x^2 + y^2 = 25; x + y = 7', 'y = sin(x)', 'y = x^3 - 4x'];
  var EXAMPLES = ['y = x^2 - 4x + 3; y = x - 1', 'H2 + O2 -> H2O', 'moles in 36 g of H2O', 'human body', 'digestive system', 'electric motor', 'pinhole camera 30, 15, 10', 'copper sulfate', 'ohms law V=12 R=6', 'mean 3 5 7 7 9', 'series 6V 2 4', 'atom Na', 'CO2', 'plant cell', '3 x 6 x 4 cm', 'cube 5', 'rectangle 3 x 6', 'circle 5 cm', 'triangle 3 4 5', 'y = x^2 - 2x - 3', '(-1, 0) (0, -3) (3, 0)'];
  var EACH = { chemical: Object.keys(S.CHEM), body: ['Organs', 'Skeleton', 'Nerves', 'Blood'], giant: ['NaCl', 'Diamond', 'Graphite', 'C60'], flametest: ['Li', 'Na', 'K', 'Ca', 'Cu', 'Ba'], profile: ['Exothermic', 'Endothermic'], covalent: ['H2O', 'O2', 'N2', 'CO2', 'NH3', 'CH4', 'HCl'], ionic: ['NaCl', 'MgO', 'CaCl2', 'Na2O'], organic: ['propane', 'ethene', 'ethanol', 'ethanoic acid'], eclipse: ['Solar', 'Lunar'], curved: ['Concave', 'Convex'], eye: ['Far', 'Near'], skin: ['Hot', 'Cold'], theorem: ['1', '2', '3', '4', '5'] };
  function plainly(t) { return String(t).toLowerCase().replace(/[^a-z0-9]+/g, ' '); }
  function things(tab, colour) {
    var pen = { c: tab === 'Maths' ? '#2F6FDE' : colour || COLOURS[0][0], w: 5, x: 0, y: 0 }, L = [];
    function put(name, words, group, make, of) { L.push({ name: name, of: of || name, words: words, group: group, tab: tab, make: make }); }
    S.LIST.filter(function (i) { return i.tab === tab; }).forEach(function (i) {
      var words = plainly([i.name].concat(i.say || [], tab).join(' ')); if (!EACH[i.id]) return put(i.name, words, '', function () { return S.make(i, pen); });
      EACH[i.id].forEach(function (o) { var f = S.set(S.make(i, pen), o), nm = S.name(f); put(nm, words + ' ' + plainly(nm + ' ' + o), i.id === 'chemical' ? 'Chemicals and their real colours' : '', function () { return f; }, i.name); });
    });
    if (tab === 'Maths') SHAPES.forEach(function (w) { put(w, plainly(w + ' maths shape graph'), '', function () { return M.command(w, pen); }); });
    if (tab === 'Chemistry') {
      put('Balance a reaction', 'balance a reaction equation', '', function () { return S.command('H2 + O2 -> H2O', pen); });
      Object.keys(S.MOL).forEach(function (m) { if (m !== 'H2O') put(S.MOL[m][0], plainly('molecule ' + m + ' ' + S.MOL[m][0]), 'Molecules', function () { return S.command('molecule ' + m, pen); }); });
    }
    return L;
  }
  /* One figure, as large as the canvas allows. Names are left off: they cannot be read this small. */
  function small(c, f, on) {
    var q = M.bounds(f), pad = f.k === 'sci' || f.k === 'text' ? 4 : 50, w = c.width / 2, h = c.height / 2, z = Math.min(w / (q[2] - q[0] + 2 * pad), h / (q[3] - q[1] + 2 * pad)), t = c.getContext('2d');
    t.setTransform(1, 0, 0, 1, 0, 0); t.clearRect(0, 0, c.width, c.height); t.scale(2, 2); t.translate(w / 2, h / 2); t.scale(z, z); t.translate(-(q[0] + q[2]) / 2, -(q[1] + q[3]) / 2);
    D.item(t, Object.assign({}, f, f.id === 'sym' || (f.k === 'sci' && f.l) ? { l: 0 } : {}, on ? { r: 1 } : {}));
  }
  function drawPaper(x, kind) {
    x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
    if (kind === 'plain') return;
    x.strokeStyle = 'rgba(47,111,222,.15)'; x.lineWidth = 1; x.beginPath();
    for (var y = 50; y < H; y += 50) { x.moveTo(0, y); x.lineTo(W, y); }
    if (kind === 'grid') for (var v = 50; v < W; v += 50) { x.moveTo(v, 0); x.lineTo(v, H); }
    x.stroke();
  }

  /* Lamps in a circuit that works are painted lit. */
  function glow(ink) { var on = K.lit(ink); return function (s) { return on.indexOf(s) !== -1 ? Object.assign({}, s, { r: 1 }) : s; }; }
  function picture(ink, paper, w, over) {
    var c = document.createElement('canvas'), x = c.getContext('2d'); c.width = w; c.height = Math.round(w * H / W); x.scale(w / W, w / W);
    drawPaper(x, paper); var lit = glow(ink); D.all(x, ink, function (s) { return { s: lit(s), t: 1 }; }); if (over) over(x); return c;
  }

  function open(o) {
    if (!document.getElementById('ibp-css')) { var st = document.createElement('style'); st.id = 'ibp-css'; st.textContent = CSS; document.head.appendChild(st); }
    var b = o.board, ro = !!o.readOnly, T = o.task || null, ref = T ? null : db().collection('iboards').doc(b.id), closed = false, before = document.activeElement;
    var P = o.plan || null, pages = [], at = 0, tool = 'pen', colour = COLOURS[0][0], width = 5, live = null, erasing = null, timer = null, saving = null, denied = false, frame = 0,
      sel = null, drag = null, clock = 0, group = null, eye = { z: 1, x: 0, y: 0, s: 1 }, touch2 = {}, pinch = null, pan = null, kind = 'draw', topic = '', find = '', calc = null, hover = 0, plays = [], calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    var kit = !ro && (!T || T.parts);
    function B(a, icon, label, more) { return '<button type="button" class="ibp-b" data-p="' + a + '" title="' + label + '" aria-label="' + label + '"' + (more || '') + '><i class="fas ' + icon + '" aria-hidden="true"></i></button>'; }
    var root = document.createElement('div');
    root.className = 'ibp'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', b.title);
    var ready = !ro && !(T && !T.lib);
    /* One line of a menu. */
    function item(attr, icon, label, note, cls) { return '<button type="button" class="ibp-i' + (cls ? ' ' + cls : '') + '" ' + attr + '><i class="fas ' + icon + '" aria-hidden="true"></i><span>' + label + (note ? '<small>' + note + '</small>' : '') + '</span></button>'; }
    function opener(name, inside, label, cls) { return '<button type="button" class="ibp-b' + (cls ? ' ' + cls : '') + '" data-menu="' + name + '" title="' + label + '" aria-label="' + label + '" aria-haspopup="true" aria-expanded="false">' + inside + '</button>'; }
    /* On show: what is used all the time. Everything else waits in one of three menus: ink, add and more. */
    root.innerHTML = '<div class="ibp-bar ibp-head">' + B('close', 'fa-arrow-left', T ? 'Back' : 'Back to iBoard') + '<div class="ibp-t"><b>' + esc(b.title) + '</b><span class="sub">' + esc(T ? T.sub || '' : [lmzSubjectLabel(b.subjectId) + ' ' + C.classLabel(b), b.topic].filter(Boolean).join(' · ')) + '</span><span class="ibp-save" role="status"></span></div>' +
      (P ? '<button type="button" class="ibp-b" data-p="plan" aria-pressed="true" title="Lesson plan" aria-label="Lesson plan"><i class="fas fa-list-check" aria-hidden="true"></i> <span class="w">Lesson plan</span></button>' : '') + '<div class="ibp-pages">' + B('prev', 'fa-chevron-left', 'Previous page') + '<span data-no></span>' + B('next', 'fa-chevron-right', 'Next page') + '</div>' + (ro ? '' : B('add', 'fa-file-circle-plus', 'Add a page', ' data-wide')) +
      '<button type="button" class="ibp-b" data-p="notes" aria-pressed="true" title="' + (T ? T.name : 'Notes') + '" aria-label="' + (T ? T.name : 'Notes') + '"><i class="fas ' + (T ? 'fa-list-check' : 'fa-note-sticky') + '" aria-hidden="true"></i></button>' + B('full', 'fa-expand', 'Full screen', ' data-wide') + (T && T.bar || '') + opener('more', '<i class="fas fa-ellipsis-vertical" aria-hidden="true"></i>', 'More') + '</div>' +
      (ro ? '' : '<div class="ibp-bar ibp-tools" role="toolbar" aria-label="Drawing">' + B('pick', 'fa-arrow-pointer', 'Select a figure to move or change it', ' data-tool') + B('pen', 'fa-pen', 'Pen', ' data-tool') + B('smart', 'fa-wand-magic-sparkles', 'Smart pen: draw a rough shape, box or cube and it becomes perfect', ' data-tool') + B('mark', 'fa-highlighter', 'Highlighter', ' data-tool') + B('rub', 'fa-eraser', 'Eraser', ' data-tool') +
        opener('ink', '<span class="ibp-dot"></span>', 'Colour and thickness') + '<span class="ibp-sep"></span>' + B('undo', 'fa-rotate-left', 'Undo') + B('redo', 'fa-rotate-right', 'Redo') +
        (ready ? '<span class="ibp-sep"></span>' + opener('add', '<i class="fas fa-plus" aria-hidden="true"></i> <span class="w">Add</span>', 'Add a diagram, formula, calculator or circuit', 'ibp-add') : kit ? '<span class="ibp-sep"></span>' + '<button type="button" class="ibp-b" data-p="kit" title="Circuit parts and wires" aria-label="Circuit parts and wires" aria-pressed="false"><i class="fas fa-bolt" aria-hidden="true"></i> <span class="w">Circuit</span></button>' : '') +
        (ready ? '<form class="ibp-in" data-make><input type="text" list="ibpEx" maxlength="4000" autocomplete="off" spellcheck="false" placeholder="Paste or type a question" title="Sizes, equations, a whole worksheet, a reaction or the name of a diagram" aria-label="Type or paste sizes, equations or a whole question"><datalist id="ibpEx">' + EXAMPLES.map(function (t) { return '<option value="' + t + '"></option>'; }).join('') + '</datalist><button class="ibp-b" title="Draw it" aria-label="Draw it"><i class="fas fa-arrow-right" aria-hidden="true"></i></button></form>' : '') + '</div>') +
      (kit ? '<div class="ibp-bar ibp-kit" role="toolbar" aria-label="Circuit parts" hidden></div>' : '') +
      '<div class="ibp-main">' + (P ? '<aside class="ibp-plan" aria-label="Lesson plan"></aside>' : '') + '<div class="ibp-stage"><div class="ibp-load"><i class="fas fa-spinner fa-spin" aria-hidden="true"></i> Opening board…</div></div><aside class="ibp-notes' + (T ? ' ibt' : '') + '">' + (T ? '' : '<label for="ibpNotes">Notes for this page</label><textarea id="ibpNotes" maxlength="20000" placeholder="' + (ro ? 'No notes on this page.' : 'Type your notes. They save by themselves.') + '" ' + (ro ? 'readonly' : '') + ' disabled></textarea>') + '</aside></div>' +
      (ro ? '' : '<div class="ibp-pop" data-pop="ink" role="group" aria-label="Colour and thickness" hidden><h5>Colour</h5><div class="row">' + COLOURS.map(function (c) { return '<button type="button" class="ibp-c" data-c="' + c[0] + '" style="background:' + c[0] + '" title="' + c[1] + '" aria-label="' + c[1] + '"></button>'; }).join('') + '</div><h5>Thickness</h5><div class="ibp-seg">' + [[3, 'Thin'], [5, 'Medium'], [10, 'Thick']].map(function (w) { return '<button type="button" data-w="' + w[0] + '">' + w[1] + '</button>'; }).join('') + '</div></div>') +
      (ready ? '<div class="ibp-pop" data-pop="add" role="group" aria-label="Add to the board" hidden>' + item('data-kind="draw"', 'fa-shapes', 'Diagrams', 'Shapes, cells, apparatus') + item('data-kind="laws"', 'fa-square-root-variable', 'Formulas', 'Maths and physics by topic') + item('data-kind="calc"', 'fa-calculator', 'Calculators', 'Every step shown') + (kit ? item('data-p="kit" aria-pressed="false"', 'fa-bolt', 'Circuit parts', 'Drag, then join with wire') : '') + '</div>' : '') +
      '<div class="ibp-pop" data-pop="more" role="group" aria-label="More" hidden>' + (ro ? '' : '<h5>Paper</h5><div class="ibp-seg">' + PAPERS.map(function (k) { return '<button type="button" data-paper="' + k[0] + '">' + k[1] + '</button>'; }).join('') + '</div>') + '<h5>Zoom</h5><div class="ibp-seg" data-keep><button type="button" data-p="zout" title="Zoom out" aria-label="Zoom out"><i class="fas fa-minus" aria-hidden="true"></i></button><button type="button" data-p="zfit" title="Fit the whole page">100%</button><button type="button" data-p="zin" title="Zoom in" aria-label="Zoom in"><i class="fas fa-plus" aria-hidden="true"></i></button></div><hr>' +
        item('data-p="hand" data-tool', 'fa-hand', 'Move around the page') + (ro ? '' : item('data-p="add"', 'fa-file-circle-plus', 'Add a page', '', 'ph')) + item('data-p="full"', 'fa-expand', 'Full screen', '', 'ph') + item('data-p="bare"', 'fa-angles-up', 'Hide the tools', '', 'big') +
        (ro ? '' : '<hr>' + item('data-p="wipe"', 'fa-broom', 'Clear the drawing') + item('data-p="drop"', 'fa-trash-can', 'Delete this page', '', 'red')) + '</div>';
    document.body.appendChild(root);
    var overflow = document.body.style.overflow; document.body.style.overflow = 'hidden';
    var stage = root.querySelector('.ibp-stage'), notes = root.querySelector('textarea') || document.createElement('textarea'), status = root.querySelector('.ibp-save'), canvas = document.createElement('canvas'), x = canvas.getContext('2d');
    canvas.className = ro ? '' : 'draw'; canvas.setAttribute('aria-label', 'Drawing area');
    var fig = document.createElement('div'); fig.className = 'ibp-fig'; fig.hidden = true; var ask = document.createElement('div'), asked = null; ask.className = 'ibp-ask'; ask.hidden = true; ask.setAttribute('role', 'group'); ask.setAttribute('aria-label', 'Shape suggestions'); var lib = document.createElement('div'); lib.className = 'ibp-lib'; lib.hidden = true; D.font(getComputedStyle(root).fontFamily);
    var back = document.createElement('button'); back.type = 'button'; back.className = 'ibp-b ibp-back'; back.dataset.p = 'bare'; back.innerHTML = '<i class="fas fa-angles-down" aria-hidden="true"></i> Tools';
    var fitBack = document.createElement('button'); fitBack.type = 'button'; fitBack.className = 'ibp-b ibp-fit'; fitBack.dataset.p = 'zfit'; fitBack.hidden = true; fitBack.title = 'Show the whole page again'; fitBack.innerHTML = '<i class="fas fa-magnifying-glass-minus" aria-hidden="true"></i><span></span>';
    if (T ? T.shy : !ro || window.innerWidth <= 760) { root.querySelector('.ibp-notes').hidden = true; root.querySelector('[data-p=notes]').setAttribute('aria-pressed', 'false'); }

    /* ---------- the menus ---------- */
    var menu = null;
    function menuShow(name) {
      if (menu) { menu.pop.hidden = true; menu.by.setAttribute('aria-expanded', 'false'); } var was = menu && menu.name; menu = null; if (!name || name === was) return;
      var by = root.querySelector('[data-menu=' + name + ']'), pop = root.querySelector('[data-pop=' + name + ']'); pop.hidden = false; by.setAttribute('aria-expanded', 'true'); menu = { name: name, by: by, pop: pop };
      var r = by.getBoundingClientRect(), w = pop.offsetWidth, top = r.bottom + 6; pop.style.left = Math.max(8, Math.min(name === 'more' ? r.right - w : r.left, window.innerWidth - w - 8)) + 'px'; pop.style.top = top + 'px'; pop.style.maxHeight = Math.max(160, window.innerHeight - top - 8) + 'px';
    }
    root.addEventListener('pointerdown', function (e) { if (menu && !menu.pop.contains(e.target) && !menu.by.contains(e.target)) menuShow(); }, true);
    function all(a) { return root.querySelectorAll('[data-p=' + a + ']'); }

    /* ---------- pages ---------- */
    function cur() { return pages[at]; }
    function make(order) { return { id: T ? 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6) : ref.collection('pages').doc().id, order: order, ink: [], notes: '', paper: C.gridFor(b.subjectId), rev: 0, change: 0, saved: 0, undo: [], redo: [] }; }
    function fromDoc(d) { var v = d.data(); return Object.assign(make(v.order || 0), { id: d.id, ink: C.readInk(v.ink), notes: String(v.notes || ''), paper: PAPERS.some(function (p) { return p[0] === v.paper; }) ? v.paper : 'plain', rev: v.rev || 0 }); }
    function after(i) { var a = pages[i].order, n = pages[i + 1]; return n ? (a + n.order) / 2 : a + 1; }
    /* This window's work as a page of its own, next to the version that is on the server. */
    function keepBoth(i, mineNow) { var p = Object.assign(make(after(i)), mineNow); pages.splice(i + 1, 0, p); touch(p); return p; }

    /* ---------- kept on this device until the server has it ---------- */
    var KEY = 'iboard:' + o.uid + ':' + b.id + ':';
    var edits = 0;
    function hold(p) { if (T) edits++; if (T) return T.touch && T.touch(pages); try { localStorage.setItem(KEY + p.id, JSON.stringify({ order: p.order, ink: JSON.stringify(p.ink), notes: p.notes, paper: p.paper, rev: p.rev })); } catch (e) { /* device storage full: the server copy still saves */ } }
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
    function touch(p) { p.change++; hold(p); if (!T || !T.quiet) say('Saving…'); clearTimeout(timer); timer = setTimeout(save, 1500); }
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
      if (T) { if (!dirty().length) return Promise.resolve(); var marks = pages.map(function (p) { return [p, p.change]; }); if (!T.quiet) say('Saving…'); return (saving = Promise.resolve(T.save && T.save(pages)).then(function (t) { saving = null; marks.forEach(function (m) { m[0].saved = m[1]; }); say(T.quiet ? '' : 'Saved'); }, function (e) { saving = null; console.warn('board draft:', e.code || e); marks.forEach(function (m) { m[0].saved = m[1]; }); say('Kept on this device', true); })); }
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
      var r = stage.getBoundingClientRect(), m = root.classList.contains('full') ? 0 : 12, k = Math.max(0.1, Math.min((r.width - m) / W, (r.height - m) / H)), d = Math.min(3, window.devicePixelRatio || 1);
      eye.s = k * eye.z; var w = Math.round(Math.min(r.width - m, W * eye.s)), h = Math.round(Math.min(r.height - m, H * eye.s));
      canvas.style.width = w + 'px'; canvas.style.height = h + 'px'; canvas.width = Math.round(w * d); canvas.height = Math.round(h * d); look(eye.x, eye.y); paint();
    }
    /* eye: how much the page is enlarged (z), the part of it in view (x, y) and screen pixels for one page unit (s). */
    function look(a, c) { eye.x = Math.max(0, Math.min(W - canvas.clientWidth / eye.s, a)); eye.y = Math.max(0, Math.min(H - canvas.clientHeight / eye.s, c)); }
    function zoom(z, cx, cy) {
      var r = canvas.getBoundingClientRect(), mx = cx === undefined ? r.left + r.width / 2 : cx, my = cy === undefined ? r.top + r.height / 2 : cy, q = [eye.x + (mx - r.left) / eye.s, eye.y + (my - r.top) / eye.s];
      eye.z = Math.max(1, Math.min(6, z)); if (eye.z < 1.03) eye.z = 1; fit(); r = canvas.getBoundingClientRect(); look(q[0] - (mx - r.left) / eye.s, q[1] - (my - r.top) / eye.s);
      root.querySelector('[data-p=zfit]').textContent = Math.round(eye.z * 100) + '%'; fitBack.hidden = eye.z === 1; fitBack.lastChild.textContent = ' ' + Math.round(eye.z * 100) + '%'; if (eye.z === 1 && tool === 'hand') { tool = 'pen'; buttons(); } repaint();
    }
    function grown() { return root.classList.contains('full'); }
    function full(on) {
      root.classList.toggle('full', on); if (!on) root.classList.remove('bare'); all('full').forEach(function (n) { var t = on ? 'Leave full screen' : 'Full screen', w = n.querySelector('span'); n.querySelector('i').className = 'fas ' + (on ? 'fa-compress' : 'fa-expand'); if (w) w.textContent = t; else { n.title = t; n.setAttribute('aria-label', t); } });
      var d = document.documentElement; if (on && !document.fullscreenElement && d.requestFullscreen) d.requestFullscreen().catch(function () { /* the page still fills the window */ }); if (!on && document.fullscreenElement) document.exitFullscreen().catch(function () {}); if (pages.length) fit();
    }
    function screenChanged() { if (!document.fullscreenElement && grown()) full(false); }
    /* Works out which lamps are lit only when the page has changed. */
    var lamps = { ink: null, at: null };
    function under() { return (cur().base || []).concat(cur().ink); }
    function bright(s) { if (lamps.ink !== cur().ink || lamps.at !== cur()) lamps = { ink: cur().ink, at: cur(), f: glow(under()) }; return lamps.f(s); }
    function paint() {
      if (!pages.length) return;
      var u = canvas.width / Math.max(1, canvas.clientWidth) * eye.s; x.setTransform(u, 0, 0, u, -eye.x * u, -eye.y * u);
      drawPaper(x, cur().paper); 
      var now = performance.now(), more = false;
      if (cur().base) D.all(x, cur().base, function (s) { return { s: bright(s), t: 1 }; });
      D.all(x, cur().ink, function (s) { var a = plays.filter(function (q) { return q.f === s; })[0], t = a ? Math.min(1, (now - a.from) / a.ms) : 1; if (t < 1) more = true; return { s: bright(s), t: t }; });
      if (T && T.over) T.over(x, at);
      if (live) D.item(x, live);
      if (sel && cur().ink.indexOf(sel) === -1) pick(null);
      if (sel) frameSel();
      if (more) repaint(); else plays = [];
      if (!calm && !clock && cur().ink.some(function (s) { return s.r; })) clock = setTimeout(function () { clock = 0; if (!closed) repaint(); }, 33);
    }
    function repaint() { if (!frame) frame = requestAnimationFrame(function () { frame = 0; paint(); }); }
    function point(e) { var r = canvas.getBoundingClientRect(); return [Math.max(0, Math.min(W, eye.x + (e.clientX - r.left) / eye.s)), Math.max(0, Math.min(H, eye.y + (e.clientY - r.top) / eye.s))]; }
    function remember(was) { var p = cur(); p.undo.push(was); if (p.undo.length > 80) p.undo.shift(); p.redo = []; touch(p); buttons(); }
    /* Checks the whole way from the last point, so a quick swipe misses nothing. */
    function rub(e) {
      var q = point(e), from = erasing.at || q, n = Math.max(1, Math.ceil(Math.hypot(q[0] - from[0], q[1] - from[1]) / 10)), p = cur();
      var left = p.ink.filter(function (s) { for (var i = 1; i <= n; i++) if (C.hits(s, from[0] + (q[0] - from[0]) * i / n, from[1] + (q[1] - from[1]) * i / n, 12)) return false; return true; });
      erasing.at = q; if (left.length !== p.ink.length) { p.ink = left; repaint(); }
    }
    /* Two fingers enlarge and move the page; so do the hand, the wheel and Ctrl with the wheel. */
    function spread() { var k = Object.keys(touch2).map(function (i) { return touch2[i]; }); return { d: Math.max(20, Math.hypot(k[0][0] - k[1][0], k[0][1] - k[1][1])), x: (k[0][0] + k[1][0]) / 2, y: (k[0][1] + k[1][1]) / 2 }; }
    canvas.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'touch') {
        touch2[e.pointerId] = [e.clientX, e.clientY];
        if (Object.keys(touch2).length === 2) {
          e.stopImmediatePropagation(); live = null; pan = null; if (drag) { cur().ink = drag.was; sel = drag.f; drag = null; } if (erasing) { var was = erasing.was; erasing = null; if (was !== cur().ink) remember(was); }
          pinch = Object.assign(spread(), { z: eye.z }); repaint(); return;
        }
      }
      if (pinch) return e.stopImmediatePropagation();
      if (e.button === 1 || (!e.button && (tool === 'hand' || (ro && eye.z > 1)))) { e.preventDefault(); e.stopImmediatePropagation(); canvas.setPointerCapture(e.pointerId); pan = { id: e.pointerId, at: [e.clientX, e.clientY], x: eye.x, y: eye.y }; }
    });
    canvas.addEventListener('pointermove', function (e) {
      if (touch2[e.pointerId]) touch2[e.pointerId] = [e.clientX, e.clientY];
      if (pinch) { e.stopImmediatePropagation(); if (Object.keys(touch2).length < 2) return; var s = spread(), a = eye.x - (s.x - pinch.x) / eye.s, c = eye.y - (s.y - pinch.y) / eye.s; look(a, c); zoom(pinch.z * s.d / pinch.d, s.x, s.y); pinch.x = s.x; pinch.y = s.y; return; }
      if (pan && pan.id === e.pointerId) { look(pan.x - (e.clientX - pan.at[0]) / eye.s, pan.y - (e.clientY - pan.at[1]) / eye.s); repaint(); }
    });
    ['pointerup', 'pointercancel'].forEach(function (n) { canvas.addEventListener(n, function (e) { delete touch2[e.pointerId]; if (pinch) { e.stopImmediatePropagation(); if (!Object.keys(touch2).length) pinch = null; } if (pan && pan.id === e.pointerId) pan = null; }); });
    canvas.addEventListener('wheel', function (e) { if (e.ctrlKey || e.metaKey) { e.preventDefault(); zoom(eye.z * Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) / 220), e.clientX, e.clientY); } else if (eye.z > 1) { e.preventDefault(); look(eye.x + (e.shiftKey ? e.deltaY : e.deltaX) / eye.s, eye.y + (e.shiftKey ? 0 : e.deltaY) / eye.s); repaint(); } }, { passive: false });
    canvas.addEventListener('pointerdown', function (e) {
      if (ro || e.button || live || erasing || drag || !e.isPrimary) return;
      if (T && T.tap && T.tap(point(e), at, tool, e)) { e.preventDefault(); return; }
      e.preventDefault(); if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur(); canvas.setPointerCapture(e.pointerId);
      if (tool === 'pick' || (sel && onHandle(e))) return grab(e);
      pick(null); if (group) clearTimeout(group.timer);
      if (tool === 'rub') { erasing = { id: e.pointerId, was: cur().ink }; rub(e); return; }
      if (C.full(cur().ink)) { PaisleyUI.toast('This page is full. Add a new page to carry on.', 'warning'); return; }
      live = { c: colour, w: tool === 'mark' ? width * 7 : width, p: point(e), id: e.pointerId }; if (tool === 'mark') live.h = 1; if (tool === 'wire') { var s0 = catchAt(live.p); live.from = s0; live.p = [s0.x, s0.y]; }
      repaint();
    });
    canvas.addEventListener('pointermove', function (e) {
      if (erasing && erasing.id === e.pointerId) return rub(e);
      if (drag && drag.id === e.pointerId) return pull(e);
      if (!live || live.id !== e.pointerId) return;
      if (live.from) { live.p = route(live.from, catchAt(point(e))); return repaint(); }
      var all = e.getCoalescedEvents ? e.getCoalescedEvents() : []; (all.length ? all : [e]).forEach(function (v) { var q = point(v); live.p.push(q[0], q[1]); });
      repaint();
    });
    function lift(e) {
      if (drag && drag.id === e.pointerId) { var d = drag; drag = null; if (d.was !== cur().ink) { if (d.mode === 'move') settleOn(); remember(d.was); } figure(); return; }
      if (erasing && erasing.id === e.pointerId) { var was = erasing.was; erasing = null; if (was !== cur().ink) remember(was); return; }
      if (!live || live.id !== e.pointerId) return;
      if (live.from && live.p.length < 4) { live = null; return repaint(); }
      var s = { c: live.c, w: live.w, p: live.from ? live.p.map(Math.round) : C.tidy(live.p) }, old = cur().ink; if (live.h) s.h = 1; live = null;
      cur().ink = old.concat([s]); remember(old); repaint();
      if (tool === 'smart') gather(s);
    }
    canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift);

    /* ---------- the smart pen: strokes drawn one after another are read together ----------
       Each entry keeps what the hand drew (s) and what stands for it on the page (now), so a line that was tidied
       on its own can still become one edge of a cube. Entries far apart never affect each other. */
    function ungroup() { if (group) clearTimeout(group.timer); group = null; }
    function gather(s) {
      var now = Date.now(); if (!group || group.page !== cur()) { ungroup(); group = { page: cur(), all: [] }; }
      group.all = group.all.filter(function (e) { return now - e.at < 15000; }).slice(-23); group.all.forEach(function (e) { e.at = Math.max(e.at, now - 9000); });
      group.all.push({ s: s, now: s, fresh: true, at: now }); clearTimeout(group.timer); group.timer = setTimeout(perfect, 700);
    }
    function perfect() {
      if (closed || !group || group.page !== cur() || live) return;
      var p = cur(), list = group.all = group.all.filter(function (e) { return p.ink.indexOf(e.now) !== -1; }); /* not the ones changed, undone or rubbed out since */
      var hint = null; if (kitOn()) { hint = symbols(list); list = group.all = group.all.filter(function (e) { return p.ink.indexOf(e.now) !== -1; }); if (!list.some(function (e) { return e.fresh; })) return; }
      var got = M.sort(list.map(function (e) { return e.s.p; }), function (i) { return list[i].fresh; }, { c: colour, w: width }); var unread = list.filter(function (e, i) { return e.fresh && !got.some(function (g) { return g.used.indexOf(i) !== -1; }); }).pop(), newest = list.filter(function (e) { return e.fresh; }).pop(); list.forEach(function (e) { e.fresh = false; });
      if (!got.length) return hint ? offer(hint.mine, hint.got) : wonder(unread);
      var was = p.ink, ink = was, f;
      got.forEach(function (g) {
        var mine = g.used.map(function (i) { return list[i]; }), last = mine[mine.length - 1].s; f = Object.assign(g.f, { c: last.c, w: last.w });
        ink = ink.filter(function (s) { return !mine.some(function (e) { return e.now === s; }); }).concat([f]);
        var done = f.k === 'box' && M.whole(mine.map(function (e) { return e.s.p; })); mine.forEach(function (e) { e.now = f; e.done = done; });
      });
      p.ink = ink; group.all = list.filter(function (e) { return !e.done; }); remember(was); got.forEach(function (g) { play(g.f); }); pick(f); if (hint) offer(hint.mine, hint.got); else wonder(unread || newest, !unread);
    }
    /* ---------- circuits: symbols drawn by hand, wires that catch the ends of parts ---------- */
    function kitOn() { return kit && !root.querySelector('.ibp-kit').hidden; }
    /* A circle with a cross, a letter in a circle, two lines side by side: each becomes the symbol. When it could be several, it asks. */
    function symbols(list) {
      var hint = null, used = [];
      function made(mine, name, x, y, z, q) { return K.part(name, x, y, Math.max(0.8, Math.min(2.4, z)), q, mine[0].s.c); }
      function others(mine) { return under().filter(function (s) { return !mine.some(function (e) { return e.now === s; }); }); }
      function swapIn(mine, f) { used = used.concat(mine); asked = { mine: mine, got: [{ f: f }] }; choose(0); }
      list.slice().forEach(function (e) {
        if (used.indexOf(e) !== -1) return; var a = M.bounds({ p: e.s.p }), w = a[2] - a[0], h = a[3] - a[1], big = Math.max(w, h); if (big < 34 || big > 300) return;
        var f = M.read([e.s.p], { c: e.s.c, w: e.s.w }), cx = (a[0] + a[2]) / 2, cy = (a[1] + a[3]) / 2; if (!f) return;
        if (f.k === 'ellipse' && Math.min(w, h) > 0.6 * big) {
          var inner = list.filter(function (i) { if (i === e || used.indexOf(i) !== -1) return false; var b = M.bounds({ p: i.s.p }), g = 0.1 * big; return b[0] > a[0] - g && b[2] < a[2] + g && b[1] > a[1] - g && b[3] < a[3] + g; }), mine = [e].concat(inner);
          if (!mine.some(function (i) { return i.fresh; }) || mine.some(function (i) { return i.quiet; })) return;
          var r = K.symbol(a, inner.map(function (i) { return i.s.p; })), t = K.track(others(mine), cx, cy, big), q = t ? t.q : 0;
          if (r.sure) return swapIn(mine, made(mine, r.sure, cx, cy, big / 56, q));
          hint = { mine: mine, got: r.list.map(function (n) { return { name: n, f: made(mine, n, cx, cy, big / 56, q) }; }) };
        } else if (f.k === 'poly' && /^(rect|square)$/.test(f.g) && e.fresh && !e.quiet && big > 1.6 * Math.min(w, h) && big < 260) {
          hint = { mine: [e], got: ['Resistor', 'Variable resistor', 'Fuse', 'Thermistor'].map(function (n) { return { name: n, f: made([e], n, cx, cy, big / 80, h > w ? 1 : 0) }; }) };
        } else if (f.k === 'line' && e.fresh) list.some(function (i) {
          if (i === e || !i.fresh || used.indexOf(i) !== -1) return false; var k = K.cell(e.s.p, i.s.p); if (!k) return false;
          swapIn([e, i], made([e], 'Cell', k.x, k.y, k.z, k.q)); return true;
        });
      });
      return hint && hint.mine.every(function (e) { return used.indexOf(e) === -1; }) ? hint : null;
    }
    function catchAt(q) { var s = K.snap(under(), q[0], q[1], Math.max(26, 22 * per())); return s || { x: q[0], y: q[1] }; }
    /* Straight when it nearly is, otherwise one square corner. The corner is there twice, which keeps it sharp. */
    function route(a, b) {
      var dx = Math.abs(b.x - a.x), dy = Math.abs(b.y - a.y); if (dx + dy < 8) return [a.x, a.y];
      if (dx < 16 || dy < 16) return [a.x, a.y, b.x, b.y];
      var leg = under().filter(function (f) { return f.k === 'sci' && f.id === 'sym'; }).map(K.place).filter(function (p) { return Math.hypot(p.c[0] - a.x, p.c[1] - a.y) < p.end + 4; })[0], flat = leg ? Math.abs(leg.u[0]) > 0.5 : dx >= dy, cx = flat ? b.x : a.x, cy = flat ? a.y : b.y;
      return [a.x, a.y, cx, cy, cx, cy, b.x, b.y];
    }
    /* A part let go on a wire sits on it and turns the way the wire runs. */
    function settleOn() {
      var f = sel; if (!f || f.k !== 'sci' || f.id !== 'sym') return; var p = K.place(f), t = K.track(under().filter(function (s) { return s !== f; }), p.c[0], p.c[1], 40); if (!t) return;
      var q = (f.q || 0) % 2 === t.q ? f.q || 0 : t.q, g = K.part(f.o, t.q ? t.x : p.c[0], t.q ? p.c[1] : t.y, f.z, q, f.c); g.l = f.l; if (!q) delete g.q; swap(f, g);
    }
    function addPart(name, spot) {
      var o = name === 'Switch' ? 'Switch (open)' : name, f = K.part(o, spot ? spot[0] : W / 2, spot ? spot[1] : H / 2, 1.2, 0, COLOURS[0][0]); if (!T) f.l = 1;
      if (C.full(cur().ink)) { PaisleyUI.toast('This page is full. Add a new page to carry on.', 'warning'); return; }
      if (!spot) f = put(f); else { var was = cur().ink; cur().ink = was.concat([f]); sel = f; settleOn(); f = sel; sel = null; remember(was); play(f); } if (f) { tool = 'pick'; pick(f); buttons(); }
    }
    function fillKit() {
      var bar = root.querySelector('.ibp-kit'); if (bar.firstChild) return;
      bar.innerHTML = '<button type="button" class="ibp-b" data-p="wire" data-tool title="Wire: drag from one part to another"><i class="fas fa-bezier-curve" aria-hidden="true"></i> Wire</button>' + K.PARTS.map(function (n) { return '<button type="button" class="ibp-b k" data-part="' + n + '" title="Press to add, or drag it onto the page"><canvas width="104" height="72" aria-hidden="true"></canvas>' + n + '</button>'; }).join('') + '<button type="button" class="ibp-b x" data-p="kit" title="Put the circuit parts away" aria-label="Put the circuit parts away"><i class="fas fa-xmark" aria-hidden="true"></i></button>';
      bar.querySelectorAll('canvas').forEach(function (c, i) { ghost(c, K.PARTS[i], 0.52); });
      var hold1 = null;
      bar.addEventListener('pointerdown', function (e) { var t = e.target.closest('[data-part]'); if (t && !e.button) hold1 = { n: t.dataset.part, x: e.clientX, y: e.clientY, id: e.pointerId }; });
      function move1(e) { if (!hold1 || hold1.id !== e.pointerId) return; if (!hold1.c) { if (Math.hypot(e.clientX - hold1.x, e.clientY - hold1.y) < 10) return; hold1.c = document.createElement('canvas'); hold1.c.className = 'ibp-ghost'; hold1.c.width = 456; hold1.c.height = 312; hold1.c.style.width = 228 * eye.s * 1.2 + 'px'; ghost(hold1.c, hold1.n, 2.28); root.appendChild(hold1.c); } hold1.c.style.left = e.clientX + 'px'; hold1.c.style.top = e.clientY + 'px'; }
      function drop1(e) { var h1 = hold1; if (!h1 || h1.id !== e.pointerId) return; hold1 = null; if (!h1.c) return; h1.c.remove(); var r = canvas.getBoundingClientRect(); if (e.type === 'pointerup' && e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom) { dropped = Date.now(); addPart(h1.n, point(e)); } }
      root.addEventListener('pointermove', move1); root.addEventListener('pointerup', drop1); root.addEventListener('pointercancel', drop1);
    }
    var dropped = 0;
    function ghost(c, n, z) { var y = c.getContext('2d'); y.translate(c.width / 2, c.height / 2); D.item(y, K.part(n === 'Switch' ? 'Switch (open)' : n, 0, 0, z, 0), 1); }
    function kitShow(on) { fillKit(); root.querySelector('.ibp-kit').hidden = !on; root.querySelector('[data-p=kit]').setAttribute('aria-pressed', String(on)); if (!on && tool === 'wire') { tool = 'pen'; buttons(); } }
    /* ---------- a drawing the pen cannot read: a small box beside it offers the closest shapes ---------- */
    /* parts: every stroke was read on its own. Only an oval with its sides, a solid with a piece missing, is worth asking about. */
    function wonder(last, parts) {
      if (!last || !group) return;
      /* its neighbours too, but not the strokes that already make up a figure together */
      var all = group.all.filter(function (e) { return e === last || !group.all.some(function (o) { return o !== e && o.now === e.now; }); });
      var mine = M.joined(all.map(function (e) { return e.s.p; }), all.indexOf(last)).map(function (i) { return all[i]; }); if (mine.some(function (e) { return e.quiet; })) return;
      var got = M.suggest(mine.map(function (e) { return e.s.p; }), { c: last.s.c, w: last.s.w }); if (!got.length) return;
      if (parts && !(mine.length > 2 && got[0].f.k === 'solid' && mine.some(function (e) { return e.now.k === 'ellipse'; }) && mine.some(function (e) { return e.now.k === 'line'; }))) return;
      offer(mine, got);
    }
    function offer(mine, got) {
      if (!mine.every(function (e) { return cur().ink.indexOf(e.now) !== -1; })) return;
      pick(null); asked = { mine: mine, got: got };
      ask.innerHTML = '<header>Did you mean?<button type="button" class="ibp-b x" data-ask="-1" title="Keep my drawing" aria-label="Keep my drawing"><i class="fas fa-xmark" aria-hidden="true"></i></button></header><div>' + got.map(function (g, i) { return '<button type="button" class="o" data-ask="' + i + '"><canvas width="152" height="108" aria-hidden="true"></canvas>' + g.name + '</button>'; }).join('') + '</div>';
      ask.hidden = false;
      ask.querySelectorAll('canvas').forEach(function (c, i) {
        var f = got[i].f, b = M.bounds(f), k = Math.min(136 / (b[2] - b[0]), 92 / (b[3] - b[1])), y = c.getContext('2d');
        y.translate(76 - (b[0] + b[2]) / 2 * k, 54 - (b[1] + b[3]) / 2 * k); y.scale(k, k); D.item(y, f.k === 'sci' ? f : Object.assign({}, f, { w: 4 / k, q: 1 }), 1);
      });
      var a = M.bounds({ p: [].concat.apply([], mine.map(function (e) { return e.s.p; })) }), cw = ask.offsetWidth, ch = ask.offsetHeight, sw = stage.clientWidth, sh = stage.clientHeight;
      function X(v) { return canvas.offsetLeft + (v - eye.x) * eye.s; } function Y(v) { return canvas.offsetTop + (v - eye.y) * eye.s; }
      var x = (X(a[0]) + X(a[2])) / 2 - cw / 2, y = Y(a[3]) + 12;
      if (y + ch > sh - 8) y = Y(a[1]) - ch - 12;
      if (y < 8) { y = Math.max(8, Math.min(sh - ch - 8, (Y(a[1]) + Y(a[3]) - ch) / 2)); x = X(a[2]) + 12 + cw < sw ? X(a[2]) + 12 : X(a[0]) - 12 - cw > 0 ? X(a[0]) - 12 - cw : x; if (x < 8 || x + cw > sw - 8) y = sh - ch - 8; }
      ask.style.left = Math.max(8, Math.min(sw - cw - 8, x)) + 'px'; ask.style.top = Math.max(8, y) + 'px';
    }
    function hush() { if (asked) { asked = null; ask.hidden = true; ask.innerHTML = ''; } }
    function choose(i) {
      var q = asked; hush(); if (!q) return; q.mine.forEach(function (e) { e.quiet = true; });
      var g = q.got[i], was = cur().ink; if (!g || !q.mine.every(function (e) { return was.indexOf(e.now) !== -1; })) return;
      cur().ink = was.filter(function (s) { return !q.mine.some(function (e) { return e.now === s; }); }).concat([g.f]);
      if (group) group.all = group.all.filter(function (e) { return q.mine.indexOf(e) === -1; });
      remember(was); play(g.f); pick(g.f);
    }
    /* Drawing on, or doing anything else, puts the box away. */
    ['pointerdown', 'wheel', 'keydown'].forEach(function (n) { root.addEventListener(n, function (e) { if (asked && !ask.contains(e.target)) hush(); }, { capture: true, passive: true }); });
    function play(f) { if (!calm) plays.push({ f: f, from: performance.now(), ms: f.k === 'graph' ? 1100 : f.k === 'text' ? 450 * f.t.length : f.k === 'table' ? 220 * f.t[0].length : f.k === 'grid' ? 180 * f.t.length : 260 }); repaint(); }

    /* ---------- figures: pick, move, size, turn, change ---------- */
    function pick(f) { if (sel === f) return; sel = f; dots = ''; figure(); repaint(); }
    function swap(f, g) { cur().ink = cur().ink.map(function (s) { return s === f ? g : s; }); if (sel === f) sel = g; }
    function change(f, g) { var was = cur().ink; swap(f, g); remember(was); figure(); repaint(); }
    function newPage() { var p = make(after(at)); p.paper = cur().paper; pages.splice(at + 1, 0, p); touch(p); go(at + 1); }
    function put(f, near) {
      if (C.full(cur().ink)) { PaisleyUI.toast('This page is full. Add a new page to carry on.', 'warning'); return; }
      var m = /^(text|table|grid|sci)$/.test(f.k) ? 0 : f.k === 'box' ? 90 : 45, b, spotAt, taken = under().filter(function (s) { return !s.h; }).map(function (s) { var a = M.bounds(s.k ? s : { p: s.p }), e = /^(graph|box|poly)$/.test(s.k) ? 40 : 0; return { p: [a[0] - e, a[1] - e, a[2] + e, a[3] + e] }; });
      function seat() { b = M.bounds(f); spotAt = M.place(taken, b[2] - b[0] + 2 * m, b[3] - b[1] + 2 * m, near); }
      if (T && T.taken) taken = taken.concat(T.taken(at));
      function spot() { var k = f; seat(); if (spotAt[2] && f.k === 'graph') { f = Object.assign({}, f, { gw: 420, gh: 330 }); seat(); }
        [0.8, 0.62].forEach(function (m) { if (spotAt[2] && /^(sci|text|grid)$/.test(k.k)) { f = Object.assign({}, k, { z: k.z * m }); seat(); } }); if (spotAt[2]) { f = k; seat(); } }
      spot();
      if (spotAt[2] && f.k !== 'text' && f.k !== 'table' && f.k !== 'grid' && pages.length < MAX_PAGES) { newPage(); taken = []; spot(); PaisleyUI.toast('That page was full, so this is on a new page', 'success'); }
      else if (spotAt[2]) PaisleyUI.toast('There is no free space here, so this overlaps. Move it, or make it smaller.', 'warning');
      f = M.move(f, spotAt[0] + m - b[0], spotAt[1] + m - b[1]); var was = cur().ink; cur().ink = was.concat([f]); remember(was); play(f); return f;
    }
    /* Handles keep their size on the screen however small the board is shown. */
    function per() { return 1 / eye.s; }
    function spots() { var b = M.bounds(sel), o = 12 * per(); return { box: [b[0] - o, b[1] - o, b[2] + o, b[3] + o], size: [b[2] + o, b[3] + o], turn: sel.k === 'box' || (sel.k === 'sci' && sel.id === 'molecule') ? [b[2] + o, b[1] - o] : null }; }
    function frameSel() {
      var s = spots(), k = per(); x.save(); x.strokeStyle = '#2b9b8f'; x.lineWidth = 1.6 * k; x.setLineDash([6 * k, 5 * k]); x.strokeRect(s.box[0], s.box[1], s.box[2] - s.box[0], s.box[3] - s.box[1]); x.setLineDash([]);
      [s.size, s.turn].forEach(function (h, i) { if (!h) return; x.beginPath(); x.arc(h[0], h[1], 8 * k, 0, 7); x.fillStyle = i ? '#2b9b8f' : '#fff'; x.fill(); x.lineWidth = 2.4 * k; x.stroke(); });
      x.restore();
    }
    function onHandle(e) { var q = point(e), s = spots(), r = (e.pointerType === 'touch' ? 24 : 14) * per(); return [s.size, s.turn].some(function (h) { return h && Math.hypot(h[0] - q[0], h[1] - q[1]) <= r; }); }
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
    var dots = '';
    function figure() {
      if (ro) return;
      var f = sel; fig.hidden = !f; if (!f) { fig.innerHTML = ''; return; }
      var b = M.bounds(f), can = f.k === 'graph' || f.k === 'box' || (f.k === 'poly' && f.g !== 'quad' && f.g !== 'ngon') || (f.k === 'ellipse' && f.rx === f.ry) || f.k === 'solid' || (f.k === 'sci' && !!S.info(f).hint), sci = f.k === 'sci' && S.info(f), ways = !(T && !T.lib) && (M.facts(f).length || f.k === 'graph'), gate = f.k === 'sci' && f.id === 'sym' && /^Switch/.test(f.o);
      var hint = f.k === 'graph' ? 'Equation' : f.k === 'box' ? '3 x 6 x 4 cm' : sci ? sci.hint : f.k === 'solid' ? (f.g === 'sphere' ? 'Radius' : f.g === 'frustum' ? 'Bottom radius x top radius x height' : 'Radius x height') : f.k === 'ellipse' ? 'Radius' : f.g === 'tri' ? 'Sides: 3 4 5' : '3 x 6 cm';
      var extra = { html: (sci && sci.names ? '<button type="button" class="ibp-b" data-f="names" aria-pressed="' + !!f.l + '">Labels</button>' : '') + (sci && sci.quarter ? B('', 'fa-rotate-right', 'Turn', ' data-f="turn"') : '') +
        (sci && sci.flip ? sci.flip.map(function (p) { return '<button type="button" class="ibp-b" data-f="flip" data-k="' + p[0] + '" aria-pressed="' + !!f[p[0]] + '"><i class="fas fa-right-left" aria-hidden="true"></i> ' + p[1] + '</button>'; }).join('') : '') +
        (f.k === 'graph' && sheets(f).length ? '<button type="button" class="ibp-b" data-f="table"><i class="fas fa-table" aria-hidden="true"></i> x and y table</button>' : '') + (f.k === 'graph' ? '<button type="button" class="ibp-b" data-f="points" aria-pressed="' + !!f.m + '">Key points</button>' + B('', 'fa-magnifying-glass-plus', 'Zoom in', ' data-f="in"') + B('', 'fa-magnifying-glass-minus', 'Zoom out', ' data-f="out"') : '') +
        (f.k === 'solid' && (f.g === 'cone' || f.g === 'frustum') ? B('', 'fa-arrows-up-down', 'Turn it upside down', ' data-f="over"') : '') + B('', 'fa-copy', 'Make a copy', ' data-f="copy"') }; extra.few = extra.html.split('<button').length < 4;
      fig.classList.toggle('up', (b[1] + b[3]) / 2 > H * 0.55);
      fig.innerHTML = '<b>' + M.name(f) + '</b>' + (can ? '<form class="ibp-in" data-fit><input type="text" maxlength="400" autocomplete="off" spellcheck="false" aria-label="' + hint + '" placeholder="' + hint + '" value="' + esc(M.sizeText(f)) + '"><button class="ibp-b">Set</button></form>' : '') +
        (ways ? '<button type="button" class="ibp-b" data-f="work"><i class="fas fa-list-ol" aria-hidden="true"></i> ' + (sci && !sci.hint ? 'Key facts' : 'Working') + '</button>' : '') +
        (sci && sci.run ? '<button type="button" class="ibp-b" data-f="run" aria-pressed="' + !!f.r + '"><i class="fas ' + (f.r ? 'fa-pause' : 'fa-play') + '" aria-hidden="true"></i> ' + (f.r ? 'Stop' : sci.run) + '</button>' : '') + (gate ? '<button type="button" class="ibp-b" data-f="gate"><i class="fas fa-toggle-' + (/closed/.test(f.o) ? 'on' : 'off') + '" aria-hidden="true"></i> ' + (/closed/.test(f.o) ? 'Open it' : 'Close it') + '</button>' : '') +
        (extra.few ? extra.html : (dots === f.k ? extra.html : '') + '<button type="button" class="ibp-b" data-f="dots" title="More for this figure" aria-label="More for this figure" aria-expanded="' + (dots === f.k) + '"><i class="fas fa-ellipsis-vertical" aria-hidden="true"></i></button>') + B('', 'fa-trash-can', 'Delete this figure', ' data-f="del"') + '<p role="alert"></p>';
    }
    /* The working or the facts beside a figure, made smaller if it is long. */
    /* The facts go beside a diagram that has the page to itself, which shrinks only as far as it must. */
    function beside(f, t) {
      for (var z = 28; z >= 18; z -= 2) {
        var x = { k: 'text', c: COLOURS[0][0], w: 3, x: 0, y: 0, z: z, t: t }, b = M.bounds(x), s = S.size(f), free = W - 100 - (b[2] - b[0]), k = Math.min(1, free / s[0], (H - 60) / s[1]);
        if (b[3] - b[1] > H - 60 || k < (z > 18 ? 0.7 : 0.45)) continue;
        var g = Object.assign({}, f, { z: f.z * k, x: 30, y: 30 }), was = cur().ink; x = M.move(x, 30 + s[0] * k + 40 - b[0], 36 - b[1]);
        cur().ink = [g, x]; remember(was); sel = g; play(x); figure(); return x;
      }
      return null;
    }
    function explain(f) { var t = f.k === 'graph' ? M.working(f.q) : M.facts(f); if (f.k === 'sci' && cur().ink.length === 1) { var x = beside(f, t.slice(0, 40)); if (x) return x; } return put({ k: 'text', c: COLOURS[0][0], w: 3, x: 0, y: 0, z: t.length > 14 ? 24 : 28, t: t.slice(0, 40) }, f); }
    function sheets(f) { try { return M.sheets(f.q, f.v); } catch (e) { return []; } }
    /* An equation on an empty page is set out like a lesson: the graph, how each point was worked out, and the working. */
    function lesson(f, lines) {
      function at(g, a, c) { var b = M.bounds(g); return M.move(g, a - b[0], c - b[1]); } function wide(g) { var b = M.bounds(g); return b[2] - b[0]; } function tall(g) { var b = M.bounds(g); return b[3] - b[1]; }
      var dark = COLOURS[0][0], round = M.curves(f.q).some(function (e) { return e.two; }), g = at(Object.assign({}, f, { gw: round ? 520 : 600, gh: round ? 419 : 390, d: 1 }), 40, 36), gb = M.bounds(g), T = sheets(f), w = (lines || M.working(f.q)).slice(0, 40), best = null, zw, zt;
      for (zw = 30; zw >= 14 && !best; zw -= 2) {
        var t = { k: 'text', c: dark, w: 3, x: 0, y: 0, z: zw, t: w }; if (wide(t) > W - gb[2] - 80 || tall(t) > H - 60) continue; var tb = 36 + tall(t);
        if (!T.length) { best = [t, []]; break; }
        for (zt = 22; zt >= 14 && !best; zt--) {
          var G = T.map(function (s) { return M.grid(s, zt, dark); }), sum = G.reduce(function (a, s) { return a + wide(s) + 24; }, -24), high = Math.max.apply(null, G.map(tall)), top = sum <= gb[2] - 30 ? gb[3] + 44 : Math.max(gb[3] + 22, tb) + 22;
          if (sum <= W - 80 && top + high <= H - 12) best = [t, G, top];
        }
      }
      if (!best) return null; var out = [g, at(best[0], gb[2] + 40, 36)], a = 40; best[1].forEach(function (s) { out.push(at(s, a, best[2])); a += wide(s) + 24; }); return out;
    }
    function teach(f, lines) { var all = !cur().ink.length && lesson(f, lines); if (!all) return null; var was = cur().ink; cur().ink = all; remember(was); all.forEach(play); return all[0]; }
    /* A diagram starts moving, and is drawn large when it has the page to itself. */
    function alive(f) { if (f.k !== 'sci') return f; var i = S.info(f), g = Object.assign({}, f, !calm && i.run ? { r: 1 } : {}); if (!cur().ink.length && f.id !== 'sym') g.z = Math.max(f.z, Math.min(1.6, 800 / i.h, 1000 / i.w)); return g; }
    /* A long line of words, cut to fit across the board. */
    function wrap(t, n) { var o = [], l = ''; String(t).split(/\s+/).forEach(function (w) { if (l && (l + ' ' + w).length > n) { o.push(l); l = ''; } l += (l ? ' ' : '') + w; }); return o.concat(l || []); }
    /* A question answered in words: the question along the top, its figure on the left, and every step. */
    function solved(q) {
      function at(g, a, c) { var b = M.bounds(g); return M.move(g, a - b[0], c - b[1]); } var a = q.ans, pen = { c: colour, w: width, x: W / 2, y: H / 2 }, f = a.graph ? M.command(a.graph, pen) : a.figure ? M.command(a.figure, pen) : null; if (a.graph && a.see) f.v = M.include(f.q, f.v, a.see);
      if (cur().ink.length) { if (f) f = put(f); put({ k: 'text', c: COLOURS[0][0], w: 3, x: 0, y: 0, z: 24, t: a.lines.slice(0, 40) }, f); return; }
      if (a.graph && teach(f, a.lines)) return;
      var top = at({ k: 'text', c: COLOURS[1][0], w: 3, x: 0, y: 0, z: 26, t: wrap((q.n ? q.n + '. ' : '') + q.text, 92).slice(0, 6) }, 40, 32), y = M.bounds(top)[3] + 34, x = 40, out = [top], t, z = 32;
      if (f) { var b = M.bounds(f), k = Math.min(1.3, 560 / (b[2] - b[0]), (H - y - 90) / (b[3] - b[1])); f = at(M.scale(f, k, k), 90, y + 40); out.push(f); x = M.bounds(f)[2] + 120; }
      do { t = at({ k: 'text', c: COLOURS[0][0], w: 3, x: 0, y: 0, z: z, t: a.lines.slice(0, 40) }, x, y); z -= 2; } while (z >= 14 && (M.bounds(t)[3] > H - 24 || M.bounds(t)[2] > W - 24));
      out.push(t); var was = cur().ink; cur().ink = out; remember(was); out.slice(1).forEach(play);
    }
    /* A pasted worksheet: a page for each question, with the graph, the working, and the question in the notes. */
    function worksheet(Q) {
      var first = -1, made = 0;
      Q.slice(0, 20).forEach(function (q) {
        var f; if (!q.ans && !q.eqs.length) return; if (!q.ans) try { f = M.command(q.eqs.join('; '), { c: colour, w: width, x: W / 2, y: H / 2 }); } catch (e) { return; }
        if (cur().ink.length || made) { if (pages.length >= MAX_PAGES) return; newPage(); }
        if (first < 0) first = at; made++;
        if (!cur().notes) cur().notes = (q.n ? q.n + '. ' : '') + q.text;
        if (q.ans) return solved(q);
        if (f.k === 'graph' && teach(f)) return; f = put(f); if (f && f.k === 'graph') explain(f);
      });
      if (first < 0) throw new Error('I could not read an equation in that. Try one question at a time.');
      go(first); show(); if (made > 1) PaisleyUI.toast(made + ' questions solved, one on each page', 'success');
      if (made < Q.length) PaisleyUI.toast((Q.length - made) + ' of the questions could not be worked out, so nothing was guessed', 'warning');
    }

    /* ---------- the library of diagrams ---------- */
    var tab = /phys/.test(b.subjectId) ? 'Physics' : /chem/.test(b.subjectId) ? 'Chemistry' : /bio/.test(b.subjectId) ? 'Biology' : /math/.test(b.subjectId) ? 'Maths' : 'Physics';
    function shelf(open) {
      if (T && !T.lib) return;
      clearInterval(hover); hover = 0; lib.hidden = !open; if (!open) { lib.innerHTML = ''; return; }
      pick(null); ungroup(); root.classList.remove('bare');
      function seg(name, L, on) { return '<div class="ibp-seg" role="group">' + L.map(function (k) { return '<button type="button" data-' + name + '="' + k[0] + '" aria-pressed="' + (k[0] === on) + '">' + k[1] + '</button>'; }).join('') + '</div>'; }
      var topics = kind === 'laws' && !calc ? IBoardSheet.LIST.reduce(function (a, c) { if (c.tab === tab && a.indexOf(c.topic) < 0) a.push(c.topic); return a; }, []) : [];
      lib.innerHTML = '<div class="ibp-tabs">' + seg('kind', [['draw', 'Diagrams'], ['laws', 'Formulas'], ['calc', 'Calculators']], kind) + seg('tab', ['Maths', 'Physics', 'Chemistry', 'Biology'].map(function (t) { return [t, t]; }), tab) + '<div class="ibp-look">' +
        (topics.length > 1 ? '<select aria-label="Go to a topic"><option value="">All topics</option>' + topics.map(function (t) { return '<option>' + esc(t) + '</option>'; }).join('') + '</select>' : '') + '<input type="search" class="ibp-find" placeholder="Search" aria-label="Search all subjects" value="' + esc(find) + '">' + B('lib', 'fa-xmark', 'Close') + '</div></div><div class="ibp-grid"></div>';
      topic = ''; var go1 = lib.querySelector('select'); if (go1) go1.onchange = function () { topic = go1.value; find = ''; lib.querySelector('.ibp-find').value = ''; fill(); lib.querySelector('.ibp-grid').scrollTop = 0; };
      lib.querySelector('.ibp-find').addEventListener('input', function () { find = this.value; calc = null; fill(); }); fill(); (lib.querySelector('[data-calc] input') || lib.querySelector('[aria-pressed=true]')).focus({ preventScroll: true });
    }
    /* Everything on the shelf, or what matches the search in every subject. */
    function fill() {
      clearInterval(hover); hover = 0; var grid = lib.querySelector('.ibp-grid'), q = plainly(find).trim(), n = 0; grid.innerHTML = '';
      if (calc) return form(grid);
      function fits(t) { return !q || q.split(' ').every(function (w) { return t.indexOf(w) >= 0; }); }
      function head(t) { var h4 = document.createElement('h4'); h4.textContent = t; grid.appendChild(h4); }
      if (q || kind === 'draw') (q ? ['Maths', 'Physics', 'Chemistry', 'Biology'] : [tab]).forEach(function (t) {
        var L = things(t, colour).filter(function (i) { return fits(i.words); }), groups = ['', 'Chemicals and their real colours', 'Molecules'];
        groups.forEach(function (g) { var G = L.filter(function (i) { return i.group === g; }); if (!G.length) return; if (g || q) head(g || t); G.forEach(function (i) { n++; card(grid, i.name, i.make()); }); });
      });
      if (q || kind === 'calc') { var K2 = IBoardFormulas.LIST.filter(function (c) { return (q || c.tab === tab) && fits(plainly([c.name, c.law || '', c.tab, 'formula calculator'].concat(c.say).join(' '))); }); if (q && K2.length) head('Calculators'); K2.forEach(function (c) { n++; var k = document.createElement('button'); k.type = 'button'; k.className = 'ibp-card calc'; k.dataset.calc = c.id; k.innerHTML = esc(c.name) + '<small>' + esc(c.law || 'Every step shown') + '</small>'; grid.appendChild(k); }); }
      if (q || kind === 'laws') laws(grid, IBoardSheet.LIST.filter(function (c) { return (q || c.tab === tab && (!topic || c.topic === topic)) && fits(plainly([c.name, c.topic, c.tab, c.where, 'formula'].join(' '))); }), !!q, function () { n++; }, head);
      if (!n) { var p = document.createElement('p'); p.textContent = 'Nothing matches that. Try a shorter word.'; grid.appendChild(p); }
    }
    /* The formula sheets, topic by topic. Each one can go on the board, or open its calculator. */
    function laws(grid, L, all, count, head) {
      var topics = []; L.forEach(function (c) { var t = all ? c.tab + ': ' + c.topic : c.topic; if (topics.indexOf(t) < 0) topics.push(t); });
      topics.forEach(function (t) {
        head(t);
        L.forEach(function (c) { if ((all ? c.tab + ': ' + c.topic : c.topic) !== t) return; count(); var k = document.createElement('div'); k.className = 'ibp-card law'; k.innerHTML = '<span>' + esc(c.name) + '</span><b>' + esc(c.law) + '</b><small>' + esc(c.where) + '</small><p><button type="button" class="ibp-b" data-law="' + IBoardSheet.LIST.indexOf(c) + '"><i class="fas fa-plus" aria-hidden="true"></i> Board</button>' + (c.calc ? '<button type="button" class="ibp-b" data-calc="' + c.calc + '"><i class="fas fa-calculator" aria-hidden="true"></i> Work it out</button>' : '') + '</p>'; grid.appendChild(k); });
      });
    }
    function card(grid, name, f) {
      var k = document.createElement('button'), c = document.createElement('canvas');
      function draw(on) { small(c, f, on); }
      k.type = 'button'; k.className = 'ibp-card'; c.width = 420; c.height = 280; draw(); k.appendChild(c); k.appendChild(document.createTextNode(name));
      if (!calm && f.k === 'sci' && S.info(f).run) { var stop = function () { clearInterval(hover); hover = 0; draw(); }; k.onmouseenter = k.onfocus = function () { clearInterval(hover); hover = setInterval(function () { draw(true); }, 40); }; k.onmouseleave = k.onblur = stop; }
      k.onclick = function () { use(f); }; grid.appendChild(k);
    }
    /* A figure from the shelf or from a lesson plan, onto the page. Words keep their own colour. */
    function use(f) { shelf(false); var g = Object.assign({}, f, f.k === 'text' ? {} : { c: colour }); g = (g.k === 'graph' && teach(g)) || put(alive(g)); if (g) { tool = 'pick'; pick(g); buttons(); } return g; }
    /* A calculator: the boxes on the left, every step on the right as they are filled in. */
    function form(grid) {
      grid.innerHTML = '<form class="ibp-calc" data-calc><div><button type="button" class="ibp-b" data-back="1"><i class="fas fa-arrow-left" aria-hidden="true"></i> ' + (kind === 'laws' ? 'All formulas' : 'All calculators') + '</button><h4 style="margin-top:.9rem">' + esc(calc.name) + '</h4>' + calc.fields.map(function (f, i) { return '<label for="ibpq' + i + '">' + esc(f[1]) + '</label><input id="ibpq' + i + '" name="' + f[0] + '" type="text" autocomplete="off" spellcheck="false" maxlength="200"' + (f[3] ? '' : ' inputmode="text"') + ' value="' + esc(f[2]) + '">'; }).join('') + '<div class="go"><button class="ibp-b" aria-pressed="true"><i class="fas fa-plus" aria-hidden="true"></i> Put on the board</button></div></div><div class="ibp-out" role="status"></div></form>';
      grid.querySelector('form').addEventListener('input', sums); sums();
    }
    function sums() {
      var v = {}, out = lib.querySelector('.ibp-out'), r; lib.querySelectorAll('.ibp-calc input').forEach(function (i) { v[i.name] = i.value; });
      try { r = { t: calc.run(v) }; } catch (e) { r = { t: [e.message], bad: true }; }
      out.classList.toggle('bad', !!r.bad); out.innerHTML = r.t.map(function (l) { return '<div>' + esc(l) + '</div>'; }).join(''); return r;
    }
    function act(a, key) {
      var f = sel, dark = COLOURS[0][0]; if (!f) return;
      if (a === 'dots') { dots = dots === f.k ? '' : f.k; return figure(); }
      if (a === 'work') explain(f);
      if (a === 'run') change(f, Object.assign({}, f, { r: f.r ? 0 : 1 }));
      if (a === 'over') change(f, Object.assign({}, f, f.g === 'cone' ? { v: f.v ? 0 : 1 } : { s: [f.s[1], f.s[0], f.s[2]] }));
      if (a === 'names') change(f, Object.assign({}, f, { l: f.l ? 0 : 1 }));
      if (a === 'gate') change(f, Object.assign({}, f, { o: /closed/.test(f.o) ? 'Switch (open)' : 'Switch (closed)' }));
      if (a === 'turn') change(f, Object.assign({}, f, { q: ((f.q || 0) + 1) % 4 }));
      if (a === 'flip') { var o = {}; o[key] = f[key] ? 0 : 1; change(f, Object.assign({}, f, o)); }
      if (a === 'table') { var S2 = sheets(f); if (!f.d) { change(f, Object.assign({}, f, { d: 1 })); f = sel; } S2.forEach(function (s) { put(M.grid(s, 22, dark), f); }); }
      if (a === 'points') change(f, Object.assign({}, f, { m: f.m ? 0 : 1 }));
      if (a === 'in' || a === 'out') { var k = a === 'in' ? 0.5 : 2, v = f.v, mx = (v[0] + v[1]) / 2, my = (v[2] + v[3]) / 2, n = [mx + (v[0] - mx) * k, mx + (v[1] - mx) * k, my + (v[2] - my) * k, my + (v[3] - my) * k], g = Object.assign({}, f, { v: n }); if (n[1] - n[0] > 1e-3 && M.valid(g)) change(f, g); }
      if (a === 'copy') { var c = put(Object.assign({}, f), f); if (c) { tool = 'pick'; pick(c); buttons(); } }
      if (a === 'del') { var was = cur().ink; cur().ink = was.filter(function (s) { return s !== f; }); remember(was); pick(null); repaint(); }
    }
    root.addEventListener('submit', function (e) {
      e.preventDefault(); if (ro || !pages.length || live || drag) return;
      var i = e.target.querySelector('input'), f, Q;
      try {
        var words = e.target.hasAttribute('data-make') && IBoardWords.wordy(i.value) && IBoardWords.read(i.value).filter(function (q) { return q.ans || q.eqs.length || q.err || q.n; });
        if (words && words.some(function (q) { return q.ans; })) { shelf(false); worksheet(words); i.value = ''; i.blur(); return; }
        if (words && words[0] && words[0].err) throw new Error(words[0].err);
        if (e.target.hasAttribute('data-make') && (Q = M.questions(i.value)).length && (Q.length > 1 || Q[0].eqs.length > 1)) { shelf(false); worksheet(Q); i.value = ''; i.blur(); return; }
        if (e.target.hasAttribute('data-calc')) { f = sums(); if (f.bad) return; shelf(false); f = put({ k: 'text', c: COLOURS[0][0], w: 3, x: 0, y: 0, z: 30, t: f.t.slice(0, 40) }); if (f) { tool = 'pick'; pick(f); buttons(); } return; }
        if (e.target.hasAttribute('data-make')) { f = alive(M.command(i.value, { c: colour, w: width, x: W / 2, y: H / 2 })); f = (f.k === 'graph' && teach(f)) || put(f); if (f) { shelf(false); i.value = ''; i.blur(); if (tool !== 'smart') tool = 'pick'; pick(f); buttons(); } }
        else if (sel) { f = M.resize(sel, i.value); change(sel, f); play(f); }
      } catch (err) { if (e.target.hasAttribute('data-make')) PaisleyUI.toast(words && !(words[0] && words[0].err) ? 'I am not sure how to work that one out, so I have not guessed. Check that every number has its unit, or press Add, then Formulas.' : err.message, 'warning'); else fig.querySelector('p').textContent = err.message; }
    });
    function step(from, to) { var p = cur(); ungroup(); if (live || erasing || drag || !p[from].length) return; p[to].push(p.ink); p.ink = p[from].pop(); touch(p); repaint(); buttons(); }

    /* ---------- the bars ---------- */
    function press(sel, test) { root.querySelectorAll(sel).forEach(function (n) { n.setAttribute('aria-pressed', String(test(n))); }); }
    function buttons() {
      var p = cur(); function q(a) { return root.querySelector('[data-p=' + a + ']'); }
      var no1 = root.querySelector('[data-no]'); no1.textContent = (at + 1) + ' / ' + pages.length; no1.setAttribute('aria-label', 'Page ' + (at + 1) + ' of ' + pages.length); q('prev').disabled = at === 0; q('next').disabled = at === pages.length - 1; q('notes').classList.toggle('ibp-has', !!p.notes.trim()); q('hand').setAttribute('aria-pressed', String(tool === 'hand'));
      if (ro) return;
      q('undo').disabled = !p.undo.length; q('redo').disabled = !p.redo.length; q('wipe').disabled = !p.ink.length; all('add').forEach(function (n) { n.disabled = pages.length >= (T ? 12 : MAX_PAGES); }); root.querySelector('.ibp-dot').style.cssText = 'background:' + colour + ';width:' + (12 + width) + 'px;height:' + (12 + width) + 'px'; q('drop').disabled = !!p.base || (!!T && pages.length < 2);
      press('[data-paper]', function (n) { return n.dataset.paper === p.paper; });
      canvas.classList.toggle('pick', tool === 'pick'); canvas.classList.toggle('hand', tool === 'hand'); press('[data-tool]', function (n) { return n.dataset.p === tool; }); press('[data-c]', function (n) { return n.dataset.c === colour; }); press('[data-w]', function (n) { return Number(n.dataset.w) === width; });
    }
    function show() { ungroup(); pick(null); notes.value = cur().notes; buttons(); repaint(); if (T && T.show) T.show(at); if (P && P.show) P.show(at); }
    function go(i) { if (i < 0 || i >= pages.length || live || erasing || drag) return; at = i; show(); }
    function drop() {
      var p = cur();
      PaisleyUI.confirm('Delete page ' + (at + 1) + ', its drawing and its notes? This cannot be undone.', { title: 'Delete page', confirmLabel: 'Delete page', danger: true }).then(function (yes) {
        if (!yes || closed) return;
        if (T) { var n = pages.indexOf(p); if (n === -1) return; pages.splice(n, 1); at = Math.min(at, pages.length - 1); touch(cur()); return show(); }
        return Promise.resolve(saving).then(function () {
          var i = pages.indexOf(p); if (i === -1) return;
          p.saved = p.change; var rest = pages.filter(function (k) { return k !== p; }), w = db().batch();
          w.delete(ref.collection('pages').doc(p.id)); w.update(ref, { pageCount: Math.max(1, rest.length), updatedAt: stamp() });
          return w.commit().then(function () { letGo(p.id); i = pages.indexOf(p); pages.splice(i, 1); if (!pages.length) pages.push(make(1)); at = Math.min(at > i ? at - 1 : at, pages.length - 1); show(); });
        });
      }).catch(function () { PaisleyUI.toast('The page could not be deleted. Try again.', 'error'); });
    }
    root.addEventListener('click', function (e) {
      var t = e.target.closest('button'); if (!t || t.disabled || t.closest('.ibp-plan')) return;
      var a = t.dataset.p;
      if (a === 'plan') { var pn = root.querySelector('.ibp-plan'); pn.hidden = !pn.hidden; t.setAttribute('aria-pressed', String(!pn.hidden)); return; }
      if (t.dataset.menu) return menuShow(t.dataset.menu);
      if (menu && menu.pop.contains(t) && !t.closest('[data-keep]')) menuShow();
      if (t.dataset.x) return T.press(t.dataset.x, t, at);
      if (a === 'close') { var ok = T && T.leave && T.leave(); return ok ? ok.then(function (y) { if (y) close(true); }) : close(); }
      if (a === 'notes') { var n = root.querySelector('.ibp-notes'); n.hidden = !n.hidden; t.setAttribute('aria-pressed', String(!n.hidden)); return; }
      if (!pages.length) return;
      if (a === 'zin') return zoom(eye.z * 1.35); if (a === 'zout') return zoom(eye.z / 1.35); if (a === 'zfit') return zoom(1);
      if (a === 'full') return full(!grown()); if (a === 'bare') { root.classList.toggle('bare'); return; }
      if (a === 'hand') { if (tool === 'hand') tool = 'pen'; else { if (eye.z === 1) zoom(1.6); tool = 'hand'; pick(null); ungroup(); } return buttons(); }
      if (a === 'prev') return go(at - 1);
      if (a === 'next') return go(at + 1);
      if (ro) return;
      if (t.dataset.tab) { tab = t.dataset.tab; calc = null; return shelf(true); }
      if (t.dataset.kind) { kind = t.dataset.kind; calc = null; find = ''; return shelf(true); }
      if (t.dataset.calc) { calc = IBoardFormulas.by(t.dataset.calc); return shelf(true); } if (t.dataset.back) { calc = null; return shelf(true); }
      if (t.dataset.law) { var law = IBoardSheet.LIST[t.dataset.law]; shelf(false); var lf = put({ k: 'text', c: COLOURS[0][0], w: 3, x: 0, y: 0, z: 32, t: [law.name, law.law].concat(law.where || []) }); if (lf) { tool = 'pick'; pick(lf); buttons(); } return; }
      if (t.dataset.part) { if (Date.now() - dropped > 300) { shelf(false); addPart(t.dataset.part); } return; }
      if (a === 'kit') { shelf(false); return kitShow(root.querySelector('.ibp-kit').hidden); }
      if (a === 'lib') return shelf(false);
      if (t.closest('.ibp-lib')) return;
      if (t.dataset.ask) return choose(Number(t.dataset.ask));
      if (t.dataset.f) return act(t.dataset.f, t.dataset.k);
      shelf(false);
      if (t.dataset.c) { colour = t.dataset.c; if (sel) change(sel, Object.assign({}, sel, { c: colour })); if (tool === 'rub') tool = 'pen'; return buttons(); }
      if (t.dataset.w) { width = Number(t.dataset.w); return buttons(); }
      if (t.hasAttribute('data-tool')) { tool = a; ungroup(); if (a !== 'pick') pick(null); return buttons(); }
      if (a === 'undo') step('undo', 'redo');
      if (a === 'redo') step('redo', 'undo');
      if (a === 'wipe') { var was = cur().ink; cur().ink = []; remember(was); repaint(); }
      if (t.dataset.paper) { cur().paper = t.dataset.paper; touch(cur()); buttons(); repaint(); }
      if (a === 'add') newPage();
      if (a === 'drop') drop();
    });
    /* Pasting keeps the lines apart, so a whole question or worksheet can go into the one-line box. */
    if (root.querySelector('[data-make] input')) root.querySelector('[data-make] input').addEventListener('paste', function (e) {
      var t = e.clipboardData.getData('text'); if (!/[\r\n]/.test(t.trim())) return;
      e.preventDefault(); this.setRangeText(t.trim().split(/[\r\n]+/).map(function (l) { return l.trim(); }).filter(Boolean).join('; ').slice(0, 4000), this.selectionStart, this.selectionEnd, 'end');
    });
    notes.addEventListener('input', function () { if (ro || !pages.length) return; cur().notes = notes.value; touch(cur()); });
    function keys(e) {
      if (menu && e.key === 'Escape') { var by = menu.by; menuShow(); return by.focus(); }
      if (!pages.length || ro || drag || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
      if (sel && (e.key === 'Delete' || e.key === 'Backspace')) { e.preventDefault(); return act('del'); }
      if (e.key === 'Escape' && !lib.hidden) return shelf(false);
      if (sel && e.key === 'Escape') return pick(null);
      if (sel && /^Arrow/.test(e.key)) { e.preventDefault(); return change(sel, M.move(sel, e.key === 'ArrowLeft' ? -10 : e.key === 'ArrowRight' ? 10 : 0, e.key === 'ArrowUp' ? -10 : e.key === 'ArrowDown' ? 10 : 0)); }
      if (!(e.ctrlKey || e.metaKey)) return;
      var k = e.key.toLowerCase(); if (k !== 'z' && k !== 'y') return;
      e.preventDefault(); if (k === 'y' || e.shiftKey) step('redo', 'undo'); else step('undo', 'redo');
    }
    function hidden() { if (document.visibilityState === 'hidden') save(); }
    function online() { if (dirty().length) save(); }
    document.addEventListener('keydown', keys); document.addEventListener('visibilitychange', hidden); window.addEventListener('online', online); document.addEventListener('fullscreenchange', screenChanged);
    var watch = new ResizeObserver(function () { if (pages.length) fit(); }); watch.observe(stage);

    /* Leaves only when everything is saved, or says that it is kept on this device. */
    function close(force) {
      if (closed) return;
      function end() {
        closed = true; clearInterval(hover); document.removeEventListener('fullscreenchange', screenChanged); if (grown() && document.fullscreenElement) document.exitFullscreen().catch(function () {}); clearTimeout(timer); clearTimeout(clock); ungroup(); watch.disconnect(); cancelAnimationFrame(frame);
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

    (T ? Promise.resolve() : ref.collection('pages').orderBy('order').get()).then(function (q) {
      if (closed) return;
      pages = T ? T.pages.map(function (p, i) { return Object.assign(make(i + 1), p); }) : q.docs.map(fromDoc); if (!ro && !T) recover(); if (!pages.length) pages.push(make(1));
      notes.disabled = false; stage.innerHTML = ''; stage.appendChild(canvas); stage.appendChild(fig); stage.appendChild(ask); stage.appendChild(lib); stage.appendChild(back); stage.appendChild(fitBack); if (T && T.ready) T.ready(api()); if (P && P.ready) P.ready(api()); fit(); show(); if (kit && T) kitShow(!!T.kit); if (!dirty().length) say(ro ? 'View only' : T && T.quiet ? '' : 'Saved');
    }).catch(function (e) {
      console.error('iboard open:', e); if (closed) return;
      stage.innerHTML = '<div class="ibp-load">This board could not be opened. Check your connection and try again.</div>';
    });
    /* What a task may do with the page. */
    function api() { return { root: root, aside: root.querySelector('.ibp-notes'), pages: pages, at: function () { return at; }, go: go, repaint: repaint, touch: function () { touch(cur()); }, put: put, pick: pick, chosen: function () { return sel; }, point: point, tool: function (t) { tool = t; buttons(); }, kit: function (on) { if (kit) kitShow(on); }, close: close, dirty: function () { return edits > 0; },
      use: use, calc: function (id) { calc = IBoardFormulas.by(id); if (calc) { kind = 'calc'; shelf(true); } }, clean: function () { if (cur().ink.length && pages.length < MAX_PAGES) newPage(); }, enter: function (t) { var f = root.querySelector('[data-make]'); f.querySelector('input').value = t; f.requestSubmit(); },
      ink: function (list) { var was = cur().ink; cur().ink = list; remember(was); pick(null); repaint(); }, save: function () { return Promise.resolve(saving).then(save); } }; }
    root.querySelector('[data-p=close]').focus();
    return { board: b, close: close };
  }
  return { open: open, picture: picture, things: things, thumb: small };
})();
