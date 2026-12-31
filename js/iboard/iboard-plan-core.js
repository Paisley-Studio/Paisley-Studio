/* Lesson plans: the parts with no page in them, so they can be tested with node (functions/test/iboard-plan.test.js).
   Who has lesson plans, the steps of a plan, which iBoard tools suit a topic, and how a step is set out on a board.

   iboardSettings/access.lessonPlans = { on: bool, off: { [tutorUid]: true } }   on top of iBoard itself
   firestore.rules (lpOn) decides the same things: keep them in step.

   lessonPlans/{id}.steps is JSON: [{ id, kind, name, mins, notes, bare: 1 if its tools wait in the tray, items: [] }]
     item = { id, t: 'fig', n: name, f: figure }     a diagram, shape, graph or formula from the iBoard
            { id, t: 'ask', q: text }                a question, or words to write on the board
            { id, t: 'calc', n: name, c: id }        a calculator
            { id, t: 'kit', n: name }                circuit parts and wires */
var IBoardPlanCore = (function () {
  'use strict';
  var C = IBoardCore, M = IBoardMaths, W = C.W, H = C.H;
  var MAX_STEPS = 20, MAX_ITEMS = 12, MAX_JSON = 300000;
  /* kind: [name, icon, colour on the time bar] */
  var KINDS = {
    start: ['Starter', 'fa-bolt', '#F5C842'], teach: ['Teach', 'fa-chalkboard', '#245F5A'], example: ['Worked example', 'fa-list-ol', '#55BFB3'],
    practice: ['Practice', 'fa-pen', '#8E7CC3'], talk: ['Discuss', 'fa-comments', '#6FA8DC'], check: ['Check', 'fa-circle-check', '#E8A33D']
  };

  function access(settings, tutor) {
    var a = C.tutorAccess(settings, tutor), lp = (settings && settings.lessonPlans) || {};
    if (!a.ok) return a;
    if (lp.on !== true) return { ok: false, why: 'Lesson plans are off for all tutors', classes: [] };
    if ((lp.off || {})[tutor.id]) return { ok: false, why: 'Lesson plans are off for this tutor', classes: [] };
    return a;
  }

  /* ---------- days: 'YYYY-MM-DD' in the tutor's own time ---------- */
  function two(n) { return (n < 10 ? '0' : '') + n; }
  function iso(d) { return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()); }
  function day(s) { var p = String(s).split('-').map(Number); return new Date(p[0], p[1] - 1, p[2], 12); }
  function isDay(s) { return /^\d{4}-\d{2}-\d{2}$/.test(s || '') && iso(day(s)) === s; }
  function add(s, n) { var d = day(s); d.setDate(d.getDate() + n); return iso(d); }
  function week(s) { var back = (day(s).getDay() + 6) % 7, out = []; for (var i = 0; i < 7; i++) out.push(add(s, i - back)); return out; }
  function mins(t) { var m = /^(\d{1,2}):(\d{2})/.exec(t || ''); return m ? m[1] * 60 + Number(m[2]) : null; }
  function span(a, b) { var x = mins(a), y = mins(b); return x === null || y === null || y <= x ? 0 : y - x; }
  function link(t) { t = String(t || '').trim(); if (/^meet\.google\.com\//i.test(t)) t = 'https://' + t; return /^https:\/\/[^\s"'<>]+$/i.test(t) && t.length <= 400 ? t : ''; }

  /* ---------- steps ---------- */
  function id(p) { return p + Math.random().toString(36).slice(2, 10); }
  function step(kind, name, m, items) { return { id: id('s'), kind: kind, name: name, mins: m, notes: '', items: items || [] }; }
  function item(o) { return Object.assign({ id: id('i'), n: '' }, o); }
  function okItem(i) {
    if (!i || typeof i !== 'object') return false;
    if (i.t === 'fig') return !!i.f && /^#[0-9a-f]{6}$/i.test(i.f.c) && M.valid(i.f);
    if (i.t === 'ask') return typeof i.q === 'string' && !!i.q.trim();
    if (i.t === 'calc') return typeof IBoardFormulas === 'undefined' || IBoardFormulas.LIST.some(function (c) { return c.id === i.c; });
    return i.t === 'kit';
  }
  /* Plans come from the database, so only well-formed steps and tools get through. */
  function read(json) {
    var L; try { L = JSON.parse(json || '[]'); } catch (e) { return []; }
    return (Array.isArray(L) ? L : []).filter(function (s) { return s && typeof s === 'object'; }).slice(0, MAX_STEPS).map(function (s) {
      var o = { id: /^s[a-z0-9]{3,20}$/.test(s.id) ? s.id : id('s'), kind: Object.prototype.hasOwnProperty.call(KINDS, s.kind) ? s.kind : 'teach', name: String(s.name || '').slice(0, 120), mins: clamp(s.mins), notes: String(s.notes || '').slice(0, 4000),
        items: (Array.isArray(s.items) ? s.items : []).filter(okItem).slice(0, MAX_ITEMS).map(function (i) { return Object.assign({}, i, { id: /^i[a-z0-9]{3,20}$/.test(i.id) ? i.id : id('i'), n: String(i.n || '').slice(0, 120) }, i.t === 'ask' ? { q: i.q.slice(0, 2000) } : {}); }) };
      if (s.bare) o.bare = 1; return o;
    });
  }
  function clamp(n) { n = Math.round(Number(n)); return isFinite(n) ? Math.max(1, Math.min(180, n)) : 5; }
  function total(steps) { return steps.reduce(function (n, s) { return n + s.mins; }, 0); }
  function tools(steps) { return steps.reduce(function (n, s) { return n + s.items.length; }, 0); }
  /* The same plan for another day: new ids, so its board is its own. */
  function again(steps) { return steps.map(function (s) { return Object.assign({}, s, { id: id('s'), items: s.items.map(function (i) { return Object.assign({}, i, { id: id('i') }); }) }); }); }
  /* Stretches or squeezes the steps to fill the lesson exactly, never below a minute each. */
  function fit(steps, len) {
    if (!steps.length || len < steps.length) return steps; var t = total(steps), out = steps.map(function (s) { return Object.assign({}, s, { mins: Math.max(1, Math.round(s.mins * len / t)) }); }), left = len - total(out);
    while (left) { var by = left > 0 ? 1 : -1, big = out.reduce(function (a, s) { return s.mins > a.mins ? s : a; }); big.mins += by; left -= by; }
    return out;
  }

  /* ---------- which tools suit a topic ---------- */
  function plain(t) { return String(t || '').toLowerCase().replace(/[\u2019']/g, '').replace(/[^a-z0-9]+/g, ' ').trim(); }
  var SKIP = ' a an and the of in on to for with by from how what why is are at its it be as or using use intro introduction lesson revision review part more about work works working find finding between into ';
  function stem(w) { return w.length > 4 ? w.replace(/(ies)$/, 'y').replace(/(ations?|ings?|ed|es|s)$/, '') : w; }
  function words(t) { return plain(t).split(' ').filter(function (w) { return w.length > 1 && SKIP.indexOf(' ' + w + ' ') < 0; }).map(stem); }
  /* When a topic says this, these come first: names of diagrams, of formula topics (after a #) and of calculators (after a =). */
  var KNOWN = [
    [/quadratic|parabola|completing the square/, ['y = x^2 - 2x - 3', 'y = x^2 - 4x + 3; y = x - 1', '#Algebra']],
    [/simultaneous/, ['y = x^2 - 4x + 3; y = x - 1', 'x^2 + y^2 = 25; x + y = 7', 'y = 2x + 1', '#Algebra']],
    [/straight line|linear graph|gradient|coordinate|y mx/, ['y = 2x + 1', '#Coordinates and lines']],
    [/cubic/, ['y = x^3 - 4x']],
    [/trig|sohcahtoa|sine|cosine|tangent/, ['Right-angled triangle', 'Unit circle', 'y = sin(x)', '#Triangles and angles', '=Sine rule', '=Cosine rule']],
    [/pythag/, ['Pythagoras', 'Right-angled triangle', 'triangle 3 4 5', '=Pythagoras']],
    [/volume|surface area|3d|solid|prism/, ['3 x 6 x 4 cm', 'cylinder 3 x 8 cm', 'cone 3 x 4 cm', 'sphere 5 cm', 'frustum 6 x 3 x 8 cm', '#Volume', '#Surface area']],
    [/area|perimeter|2d shape|rectangle/, ['rectangle 3 x 6', 'square 4', 'triangle 3 4 5', 'circle 5 cm', '#Area and perimeter']],
    [/circle theorem/, ['Circle theorem 1', 'Circle theorem 2', 'Circle theorem 3', 'Circle theorem 4', 'Circle theorem 5']],
    [/circle|circumference|sector|\barc\b/, ['circle 5 cm', 'x^2 + y^2 = 25', '#Circles', '=Circumference', '=Area of a circle']],
    [/angle|polygon/, ['Angles in parallel lines', 'triangle 3 4 5', '#Triangles and angles']],
    [/fraction/, ['Fractions']], [/percent|interest|money|profit/, ['#Percentages and money', '=Percentage of an amount', '=Compound interest']],
    [/probab/, ['Probability tree', '#Probability']], [/statistic|average|mean|median|data|chart/, ['Bar and pie chart', '#Statistics', '=Mean, median, mode, range']],
    [/sequence|series and|nth term|arithmetic|geometric/, ['#Sequences and series', '=nth term']],
    [/differentiat|calculus|derivative/, ['y = x^3 - 4x', '#Differentiation']], [/integrat/, ['y = x^2 - 2x - 3', '#Integration']],
    [/indic|surd|logarithm|power/, ['#Indices, surds and logs']], [/vector|matri/, ['#Vectors and matrices']],
    [/circuit|current|voltage|electricity|resist|ohm/, ['Series circuit', 'Parallel circuit', 'Torch circuit', 'Dry cell', '*kit', '#Electricity', '=Ohm\u2019s law']],
    [/magnet|solenoid/, ['Bar magnet', 'Two magnets', 'Field around a wire', 'Solenoid', 'Electric motor', '#Magnetism']],
    [/motor/, ['Electric motor']], [/transformer/, ['Transformer', '=Transformer']],
    [/wave|sound/, ['Wave', 'Sound wave', 'Electromagnetic spectrum', '#Waves', '=Wave speed']],
    [/light|lens|optic|refract|reflect|mirror/, ['Reflection', 'Refraction', 'Converging lens', 'Diverging lens', 'Prism', 'Pinhole camera', '#Light and lenses']],
    [/force|newton/, ['Resultant force', 'Hooke\u2019s law', 'Moments', '#Forces', '=Force and acceleration']], [/moment(?!um)|lever/, ['Moments', '=Moment of a force']], [/momentum/, ['#Momentum', '=Momentum']],
    [/motion|speed|velocity|accelerat|suvat/, ['Velocity-time graph', 'Projectile', '#Motion', '=Speed', '=Acceleration', '=Motion: s, u, v, a, t']],
    [/energy|power|efficien/, ['Energy efficiency', 'Pendulum', '#Energy', '=Kinetic energy', '=Gravitational energy']],
    [/pressure|densit|hydraulic/, ['Hydraulic press', '#Density and pressure', '=Pressure', '=Density']],
    [/radioactiv|nuclear|half life|decay/, ['Alpha, beta, gamma', 'Half-life', 'Nuclear fission']], [/space|planet|solar system|eclipse/, ['Solar system', 'Eclipse']],
    [/conduct|convect|heat transfer|thermal/, ['Convection', '#Heat', '=Heat energy']], [/gas law|boyle|charles/, ['#Gases', '=Boyle\u2019s law']],
    [/atom|electron|isotope/, ['Atom', 'Energy levels', 'First 20 elements', 'Isotopes', 'Periodic table', '=Relative atomic mass from isotopes']],
    [/periodic|group [0-9]|element|alkali metal|halogen/, ['Periodic table', 'First 20 elements', 'Reactivity series', 'Atom']],
    [/ionic/, ['Ionic bonding', 'Giant structure']], [/covalent/, ['Covalent bonding', 'Molecule', 'Giant structure']], [/metallic|metal/, ['Metallic bonding', 'Reactivity series']],
    [/bonding|structure and/, ['Ionic bonding', 'Covalent bonding', 'Metallic bonding', 'Giant structure']],
    [/acid|alkali|neutrali|\bph\b|salt/, ['pH scale', 'Titration', 'Beaker', 'Conical flask', 'Hydrochloric acid', 'Sodium hydroxide', '=Titration']],
    [/titrat|concentrat/, ['Titration', 'Conical flask', '=Titration', '=Concentration']],
    [/electroly/, ['Electrolysis', 'Ionic bonding', 'Reactivity series']], [/mole|stoichio|formula mass|reacting mass/, ['=Moles and mass', '=Relative formula mass', '=Reacting masses', '=Limiting reactant', 'Balance a reaction']],
    [/balanc|equation|chemical reaction/, ['Balance a reaction', 'Energy profile']], [/rate/, ['Collision theory', 'Energy profile', 'Enzyme', '=Rate of reaction']],
    [/exotherm|endotherm|energetic/, ['Energy profile', 'Heating a beaker']], [/separat|mixture|distil|filtrat|chromato/, ['Filtration', 'Distillation', 'Fractional distillation', 'Chromatography', '=Rf value']],
    [/crude|hydrocarbon|organic|alkane|alkene|polymer/, ['Fractional distillation', 'Organic molecule', 'Polymerisation']],
    [/states of matter|particle|solid liquid/, ['States of matter', 'Heating a beaker']], [/test for|gas test|flame|ion test/, ['Gas tests', 'Flame test']],
    [/apparatus|laboratory|practical|\blab\b/, ['Beaker', 'Conical flask', 'Test tube', 'Measuring cylinder', 'Bunsen burner']],
    [/\bcells?\b(?!.*(circuit|electr))/, ['Animal cell', 'Plant cell', 'Bacterium', 'Nerve cell', '=Magnification']], [/mitosis|cell division/, ['Mitosis', 'DNA']],
    [/digest|nutrition|enzyme/, ['Digestive system', 'Villus', 'Enzyme', 'Tooth']], [/breath|respirat|lung|gas exchange/, ['Breathing system', 'Alveolus', '=Air breathed each minute']],
    [/heart|blood|circulat/, ['The heart', 'Double circulation', 'What blood is made of', '=Cardiac output']], [/kidney|excret|urin/, ['Kidneys and bladder', 'Nephron']],
    [/nerv|reflex|brain|coordination/, ['Nerve cell', 'Reflex arc', 'Synapse', 'Brain']], [/\beye\b|sense/, ['Eye', 'Ear']], [/homeosta|temperature control|skin/, ['Skin', 'Kidneys and bladder']],
    [/photosynth|leaf|plant/, ['Photosynthesis', 'Plant cell', 'Transport in plants', 'Flower']], [/pollinat|flower/, ['Flower']], [/osmosis|diffusion|active transport/, ['Osmosis', 'Plant cell', 'Alveolus']],
    [/reproduc|fertili|menstrua|pregnan/, ['Menstrual cycle', 'Fertilisation', 'Female reproductive system', 'Male reproductive system', 'Baby in the uterus']],
    [/genetic|inherit|dna|variation/, ['DNA', 'Punnett square', 'Mitosis']], [/ecolog|ecosystem|food chain|food web|environment/, ['Food chain', 'Carbon cycle', '=Quadrats', '=Energy passed on']],
    [/disease|pathogen|virus|bacteria|immun/, ['Virus', 'Bacterium', 'What blood is made of']], [/muscle|joint|skeleton|movement/, ['Muscles and joints', 'Human body']]
  ];
  /* The subject of a class to the shelf it teaches from, or '' when the iBoard has no shelf for it. */
  function shelf(subjectId) { var s = String(subjectId || ''); return /phys/.test(s) ? 'Physics' : /chem/.test(s) ? 'Chemistry' : /bio/.test(s) ? 'Biology' : /math/.test(s) ? 'Maths' : ''; }
  function science(subjectId) { return /science/.test(subjectId) && !/computer/.test(subjectId); }
  /* things: [{ name, of, words, tab }] from IBoardPage.things(), laws: IBoardSheet.LIST, calcs: IBoardFormulas.LIST
     -> { draw: [], laws: [], calcs: [], kit: bool }, best first */
  function suggest(topic, subjectId, things, laws, calcs) {
    var none = { draw: [], laws: [], calcs: [], kit: false }, mine = shelf(subjectId), sci = science(subjectId); if (!mine && !sci) return none;
    var t = plain(topic), w = words(topic); if (!w.length) return none;
    var names = []; KNOWN.forEach(function (k) { if (k[0].test(t)) k[1].forEach(function (n) { if (names.indexOf(n) < 0) names.push(n); }); });
    function here(tab) { return sci ? tab !== 'Maths' : tab === mine; }
    function rank(text, name, sign, also) {
      var at = names.indexOf(sign + name), g = also ? names.indexOf('#' + also) : -1, p = words(text), hit = w.filter(function (x) { return p.indexOf(x) >= 0; }).length;
      return (at >= 0 ? 70 - 3 * at : g >= 0 ? 30 - g : 0) + (hit === w.length ? 40 : 14 * hit);
    }
    function best(L, score, n) {
      return L.map(function (x, i) { return { x: x, s: score(x), i: i }; }).filter(function (r) { return r.s >= 14; }).sort(function (a, b) { return b.s - a.s || a.i - b.i; }).slice(0, n).map(function (r) { return r.x; });
    }
    return {
      draw: best(things.filter(function (x) { return here(x.tab); }), function (x) { return Math.max(rank(x.name + ' ' + x.words, x.name, ''), x.of !== x.name ? rank(x.name + ' ' + x.words, x.of, '') : 0); }, 12),
      laws: best(laws.filter(function (x) { return here(x.tab); }), function (x) { return rank(x.name + ' ' + x.topic, x.name, '~', x.topic); }, 8),
      calcs: best(calcs.filter(function (x) { return here(x.tab); }), function (x) { return rank(x.name, x.name, '='); }, 4),
      kit: names.indexOf('*kit') >= 0
    };
  }

  /* A lesson to start from: five steps that fill the time, with the best tools already in them. */
  function draft(topic, len, picks) {
    var t = String(topic || '').trim() || 'this topic', p = picks || {}, draw = (p.draw || []).filter(function (x, i, L) { return L.findIndex(function (y) { return y.of === x.of; }) === i; }), law = (p.laws || [])[0], calc = (p.calcs || [])[0];
    function fig(x) { return x ? [item({ t: 'fig', n: x.name, f: x.make ? x.make() : lawFig(x) })] : []; }
    var steps = [
      step('start', 'What do we already know?', 5, [item({ t: 'ask', q: 'What do you already know about ' + t + '?' })]),
      step('teach', t.charAt(0).toUpperCase() + t.slice(1), 14, fig(draw[0]).concat(fig(draw[1]))),
      step('example', 'Work one through together', 9, fig(law).concat(calc ? [item({ t: 'calc', n: calc.name, c: calc.id })] : [], !law && draw[2] ? fig(draw[2]) : [])),
      step('practice', 'Students try it', 9, p.kit ? [item({ t: 'kit', n: 'Circuit parts' })] : []),
      step('check', 'What did we learn?', 3, [item({ t: 'ask', q: 'Say one thing you learned about ' + t + ', and one thing you are not sure of.' })])
    ];
    return fit(steps, len);
  }
  function lawFig(law) { return { k: 'text', c: '#263331', w: 3, x: 0, y: 0, z: 32, t: [law.name, law.law].concat(law.where || []) }; }

  /* ---------- a step set out on a board page ---------- */
  function wrap(t, n) {
    var out = [];
    String(t).split(/\r?\n/).forEach(function (row) { var l = ''; row.split(/\s+/).forEach(function (w) { while (w.length > n) { if (l) out.push(l); l = ''; out.push(w.slice(0, n)); w = w.slice(n); } if (l && (l + ' ' + w).length > n) { out.push(l); l = ''; } l += (l && w ? ' ' : '') + w; }); if (l) out.push(l); });
    return out;
  }
  function askFig(q, z) { return { k: 'text', c: '#2F6FDE', w: 3, x: 0, y: 0, z: z || 32, t: wrap(q, Math.floor((W - 120) / ((z || 32) * 0.56))).slice(0, 40) }; }
  /* Questions along the top, then every figure in a tidy grid as large as the space allows. */
  function layout(items) {
    var asks = items.filter(function (i) { return i.t === 'ask'; }), figs = items.filter(function (i) { return i.t === 'fig'; }), out = [], z = 38, room = figs.length ? H * 0.42 : H - 60, y, T;
    do { T = asks.map(function (a, i) { return askFig((asks.length > 1 ? (i + 1) + '. ' : '') + a.q, z); }); y = 40; T = T.map(function (f) { var g = M.move(f, 56, y); y = M.bounds(g)[3] + 18; return g; }); z -= 2; } while (z >= 14 && y > room);
    out = T; if (!figs.length) return out;
    var top = asks.length ? Math.min(y + 6, H * 0.55) : 34, n = figs.length, high = H - top - 30, cols = 1, best = 0;
    for (var c = 1; c <= n; c++) { var r = Math.ceil(n / c), k = Math.min((W - 80) / c / 1.45, high / r); if (k > best + 1) { best = k; cols = c; } }
    var rows = Math.ceil(n / cols), cw = (W - 80) / cols, ch = high / rows;
    figs.forEach(function (i, at) {
      var row = Math.floor(at / cols), inRow = row === rows - 1 ? n - cols * (rows - 1) : cols, f = i.f, pad = /^(graph|box|poly|solid|ellipse)$/.test(f.k) ? 46 : 14, b = M.bounds(f), w = b[2] - b[0], h = b[3] - b[1];
      var k = Math.min((cw - 2 * pad) / w, (ch - 2 * pad) / h); if (f.k === 'text' || f.k === 'grid' || f.k === 'table') k = Math.min(k, 40 / f.z);
      var g = M.scale(f, k, k); b = M.bounds(g);
      out.push(M.move(g, 40 + (W - 80 - inRow * cw) / 2 + (at % cols + 0.5) * cw - (b[0] + b[2]) / 2, top + (row + 0.5) * ch - (b[1] + b[3]) / 2));
    });
    return out;
  }
  function ink(s) { return s.bare ? [] : layout(s.items); }

  /* True when the iBoard can work a question out by itself. It never guesses, so neither does this. */
  function solvable(q) {
    var t = String(q || '').split(/[\r\n]+/).map(function (l) { return l.trim(); }).filter(Boolean).join('; ');
    try { if (IBoardWords.wordy(t)) { var R = IBoardWords.read(t); if (R.some(function (r) { return r.ans || r.eqs.length; })) return true; if (R[0] && R[0].err) return false; } if (M.questions(t).length) return true;
      return /^(text|graph)$/.test(M.command(t, { c: '#263331', w: 5, x: 0, y: 0 }).k); } catch (e) { return false; }
  }

  return { KINDS: KINDS, KNOWN: KNOWN, MAX_STEPS: MAX_STEPS, MAX_ITEMS: MAX_ITEMS, MAX_JSON: MAX_JSON, access: access, iso: iso, day: day, isDay: isDay, add: add, week: week, mins: mins, span: span, link: link, step: step, item: item, read: read, clamp: clamp,
    total: total, tools: tools, again: again, fit: fit, plain: plain, shelf: shelf, science: science, suggest: suggest, draft: draft, lawFig: lawFig, askFig: askFig, layout: layout, ink: ink, solvable: solvable };
})();
if (typeof module !== 'undefined') module.exports = IBoardPlanCore;
