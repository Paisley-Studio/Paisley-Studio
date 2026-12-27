/* Paisley iBoard: science. Diagrams for physics, chemistry and biology, and the sums behind them.

   A diagram is one entry in a page's ink:
     { k: 'sci', id, x, y, z: scale, o: what was typed for it, l: 1 names shown, r: 1 running, a, e: turn and tilt, q: quarter turns, c, w }
   LIST says what exists. Each has a size in its own units, and DRAW[id](x, f, h, time) paints it there.
   Nothing here touches the page, so node can test it (functions/test/iboard-science.test.js). */
var IBoardScience = (function () {
  'use strict';
  var DARK = '#263331', SOFT = '#6b7f7b', BLUE = '#2F6FDE', RED = '#E74C3C', T = 2 * Math.PI;
  function fmt(n) { return IBoardMaths.fmt(n); }
  function eqs(n) { return (Math.abs(n - Number(n.toFixed(3))) < 1e-9 ? '= ' : '\u2248 ') + fmt(n); }

  /* ---------- elements: symbol, name, relative atomic mass (GCSE values) ---------- */
  var EL = 'H Hydrogen 1|He Helium 4|Li Lithium 7|Be Beryllium 9|B Boron 11|C Carbon 12|N Nitrogen 14|O Oxygen 16|F Fluorine 19|Ne Neon 20|Na Sodium 23|Mg Magnesium 24|Al Aluminium 27|Si Silicon 28|P Phosphorus 31|S Sulfur 32|Cl Chlorine 35.5|Ar Argon 40|K Potassium 39|Ca Calcium 40'.split('|').map(function (t, i) { t = t.split(' '); return { s: t[0], name: t[1], m: Number(t[2]), z: i + 1 }; });
  var MASS = { Ti: 48, Cr: 52, Mn: 55, Fe: 56, Co: 59, Ni: 59, Cu: 63.5, Zn: 65, Br: 80, Ag: 108, Sn: 119, I: 127, Ba: 137, Pt: 195, Au: 197, Hg: 201, Pb: 207 };
  EL.forEach(function (e) { MASS[e.s] = e.m; });
  function element(t) { t = String(t).trim(); return EL.filter(function (e) { return e.s === t; })[0] || EL.filter(function (e) { return e.s.toLowerCase() === t.toLowerCase() || e.name.toLowerCase() === t.toLowerCase(); })[0] || null; }
  function shells(z) { var out = []; [2, 8, 8, 2].forEach(function (n) { if (z > 0) out.push(Math.min(n, z)); z -= n; }); return out; }
  /* The common isotope, so chlorine is 35 and not 35.5. */
  function neutrons(e) { return Math.floor(e.m) - e.z; }

  /* "Ca(OH)2" -> { Ca: 1, O: 2, H: 2 }, or null if it is not a formula */
  function formula(t) {
    var i = 0;
    function part(deep) {
      var o = {}, m;
      while (i < t.length) {
        if (t[i] === '(') { i++; var g = part(true); if (!g || t[i++] !== ')') return null; m = /^\d+/.exec(t.slice(i)); if (m) i += m[0].length; Object.keys(g).forEach(function (k) { o[k] = (o[k] || 0) + g[k] * (m ? +m[0] : 1); }); continue; }
        if (t[i] === ')') return deep ? o : null;
        m = /^([A-Z][a-z]?)(\d*)/.exec(t.slice(i)); if (!m) return null;
        if (!MASS[m[1]]) { m = /^([A-Z])(\d*)/.exec(t.slice(i)); if (!m || !MASS[m[1]]) return null; }
        i += m[0].length; o[m[1]] = (o[m[1]] || 0) + (m[2] ? +m[2] : 1);
      }
      return deep ? null : o;
    }
    t = String(t).trim(); if (!/^[A-Z(]/.test(t) || t.length > 40) return null; var out = part(false); return out && Object.keys(out).length ? out : null;
  }
  function low(t) { return t.replace(/([A-Za-z)])(\d+)/g, function (_, a, n) { return a + n.replace(/\d/g, function (d) { return String.fromCharCode(0x2080 + +d); }); }); }
  function massLines(t) {
    var f = formula(t), k = Object.keys(f), sum = k.reduce(function (a, e) { return a + MASS[e] * f[e]; }, 0);
    return ['Relative formula mass of ' + low(t), '= ' + k.map(function (e) { return f[e] > 1 ? '(' + f[e] + ' \u00d7 ' + MASS[e] + ')' : MASS[e]; }).join(' + '), eqs(sum)];
  }

  /* ---------- balancing: "H2 + O2 -> H2O" ---------- */
  function isReaction(t) { return /->|\u2192|\u27f6|=>|=/.test(t) && sides(t) !== null; }
  function sides(t) {
    var p = String(t).split(/->|\u2192|\u27f6|=>|=/); if (p.length !== 2) return null;
    var out = p.map(function (s) { return s.split('+').map(function (c) { c = c.replace(/\((aq|s|l|g)\)/gi, '').replace(/[\u2080-\u2089]/g, function (d) { return d.charCodeAt(0) - 0x2080; }).trim().replace(/^\d+\s*(?=[A-Z(])/, ''); return c; }); });
    return out[0].concat(out[1]).every(formula) ? out : null;
  }
  function gcd(a, b) { return b ? gcd(b, a % b) : Math.abs(a); }
  function balance(t) {
    var S = sides(t), all = S[0].concat(S[1]), F = all.map(formula), els = [];
    F.forEach(function (f) { Object.keys(f).forEach(function (e) { if (els.indexOf(e) === -1) els.push(e); }); });
    var L = S[0].length, odd = els.filter(function (e) { return !F.slice(0, L).some(function (f) { return f[e]; }) || !F.slice(L).some(function (f) { return f[e]; }); });
    if (odd.length) throw new Error(odd.join(' and ') + (odd.length > 1 ? ' are' : ' is') + ' only on one side, so this cannot be balanced.');
    /* whole-number elimination: one row for each element, one column for each substance */
    var M = els.map(function (e) { return F.map(function (f, i) { return (f[e] || 0) * (i < L ? 1 : -1); }); }), n = all.length, lead = [], r = 0;
    for (var c = 0; c < n && r < M.length; c++) {
      var p = r; while (p < M.length && !M[p][c]) p++; if (p === M.length) continue;
      var tmp = M[p]; M[p] = M[r]; M[r] = tmp;
      M.forEach(function (row, i) { if (i === r || !row[c]) return; var a = M[r][c], b = row[c]; M[i] = row.map(function (v, j) { return v * a - M[r][j] * b; }); var g = M[i].reduce(gcd, 0) || 1; M[i] = M[i].map(function (v) { return v / g; }); });
      lead.push(c); r++;
    }
    if (lead.length !== n - 1) throw new Error(lead.length === n ? 'This cannot be balanced. Check the formulae.' : 'This can be balanced in more than one way. Split it into separate reactions.');
    var free = 0; while (lead.indexOf(free) !== -1) free++;
    var den = lead.reduce(function (l, c, i) { var d = Math.abs(M[i][c] / (gcd(M[i][c], M[i][free]) || 1)); return l * d / gcd(l, d); }, 1), k = Array(n).fill(0); k[free] = den;
    lead.forEach(function (c, i) { k[c] = -M[i][free] * den / M[i][c]; });
    var g = k.reduce(gcd, 0); k = k.map(function (v) { return v / g; }); if (k.some(function (v) { return v <= 0; })) throw new Error('This cannot be balanced. Check the formulae.');
    function show(use) { return [S[0], S[1]].map(function (s, q) { return s.map(function (c, i) { var m = use ? k[q ? L + i : i] : 1; return (m > 1 ? m : '') + low(c); }).join(' + '); }).join(' \u2192 '); }
    function tally(use, e, q) { return F.reduce(function (a, f, i) { return a + ((i < L) === !q ? (f[e] || 0) * (use ? k[i] : 1) : 0); }, 0); }
    var done = k.every(function (v) { return v === 1; });
    return { k: k, lines: [show(false)].concat(els.map(function (e) { var a = tally(false, e, 0), b = tally(false, e, 1); return e + ':  ' + a + ' on the left, ' + b + ' on the right' + (a === b ? '' : '  (not equal)'); }), done ? ['It is already balanced'] : ['Balanced:', show(true), els.map(function (e) { return e + ' ' + tally(true, e, 0) + ' = ' + tally(true, e, 1); }).join(',  ')]) };
  }

  /* ---------- molecules: atoms at real angles, in units of 0.1 nm ---------- */
  function spread(x, r, turn) { return [0, 1, 2].map(function (i) { var t = turn + i * T / 3; return ['H', x, r * Math.cos(t), r * Math.sin(t)]; }); }
  var MOL = {
    H2O: ['Water', [['O', 0, -0.2, 0], ['H', -0.76, 0.39, 0], ['H', 0.76, 0.39, 0]], [[0, 1], [0, 2]]],
    CO2: ['Carbon dioxide', [['C', 0, 0, 0], ['O', -1.16, 0, 0], ['O', 1.16, 0, 0]], [[0, 1, 2], [0, 2, 2]]],
    CH4: ['Methane', [['C', 0, 0, 0], ['H', 0, -1.09, 0]].concat([0, 1, 2].map(function (i) { var t = i * T / 3; return ['H', 1.03 * Math.cos(t), 0.36, 1.03 * Math.sin(t)]; })), [[0, 1], [0, 2], [0, 3], [0, 4]]],
    NH3: ['Ammonia', [['N', 0, -0.2, 0]].concat([0, 1, 2].map(function (i) { var t = i * T / 3; return ['H', 0.94 * Math.cos(t), 0.18, 0.94 * Math.sin(t)]; })), [[0, 1], [0, 2], [0, 3]]],
    O2: ['Oxygen', [['O', -0.6, 0, 0], ['O', 0.6, 0, 0]], [[0, 1, 2]]], H2: ['Hydrogen', [['H', -0.37, 0, 0], ['H', 0.37, 0, 0]], [[0, 1]]], N2: ['Nitrogen', [['N', -0.55, 0, 0], ['N', 0.55, 0, 0]], [[0, 1, 3]]],
    Cl2: ['Chlorine', [['Cl', -0.99, 0, 0], ['Cl', 0.99, 0, 0]], [[0, 1]]], HCl: ['Hydrogen chloride', [['Cl', -0.3, 0, 0], ['H', 0.97, 0, 0]], [[0, 1]]],
    C2H6: ['Ethane', [['C', -0.77, 0, 0], ['C', 0.77, 0, 0]].concat(spread(-1.16, 1.02, 0), spread(1.16, 1.02, T / 6)), [[0, 1], [0, 2], [0, 3], [0, 4], [1, 5], [1, 6], [1, 7]]],
    C2H4: ['Ethene', [['C', -0.67, 0, 0], ['C', 0.67, 0, 0], ['H', -1.24, -0.93, 0], ['H', -1.24, 0.93, 0], ['H', 1.24, -0.93, 0], ['H', 1.24, 0.93, 0]], [[0, 1, 2], [0, 2], [0, 3], [1, 4], [1, 5]]],
    C2H5OH: ['Ethanol', [['C', -1.19, 0.36, 0], ['C', 0, -0.53, 0], ['O', 1.19, 0.28, 0], ['H', 1.93, -0.3, 0], ['H', -2.1, -0.24, 0], ['H', -1.18, 1, 0.89], ['H', -1.18, 1, -0.89], ['H', 0.02, -1.17, 0.89], ['H', 0.02, -1.17, -0.89]], [[0, 1], [1, 2], [2, 3], [0, 4], [0, 5], [0, 6], [1, 7], [1, 8]]],
    C6H6: ['Benzene', [0, 1, 2, 3, 4, 5].map(function (i) { return ['C', 1.39 * Math.cos(i * T / 6), 1.39 * Math.sin(i * T / 6), 0]; }).concat([0, 1, 2, 3, 4, 5].map(function (i) { return ['H', 2.48 * Math.cos(i * T / 6), 2.48 * Math.sin(i * T / 6), 0]; })), [0, 1, 2, 3, 4, 5].map(function (i) { return [i, (i + 1) % 6, i % 2 ? 1 : 2]; }).concat([0, 1, 2, 3, 4, 5].map(function (i) { return [i, i + 6]; }))]
  };
  var PAINT = { H: ['#f4f6f6', 0.36], C: ['#4a5553', 0.5], O: ['#E74C3C', 0.48], N: ['#2F6FDE', 0.49], Cl: ['#39a866', 0.62] };
  function molecule(t) { t = String(t).trim(); return MOL[t] ? t : Object.keys(MOL).filter(function (k) { return k.toLowerCase() === t.toLowerCase() || MOL[k][0].toLowerCase() === t.toLowerCase(); })[0] || null; }

  /* ---------- circuits: "6 V, 2, 4" is 6 volts across 2 and 4 ohms ---------- */
  function numbers(t) { return (String(t).match(/\d+(\.\d+)?/g) || []).map(Number); }
  function circuit(t, row) {
    var n = numbers(t), V = n[0], R = n.slice(1);
    if (n.length < 2 || n.length > 5 || n.some(function (v) { return v <= 0 || v > 1e6; })) throw new Error('Type the volts, then one to four resistances, such as 6 V, 2, 4.');
    var total = row ? R.reduce(function (a, b) { return a + b; }, 0) : 1 / R.reduce(function (a, b) { return a + 1 / b; }, 0), I = V / total;
    return { V: V, R: R, total: total, I: I, each: R.map(function (r) { return row ? { i: I, v: I * r } : { i: V / r, v: V }; }) };
  }
  function circuitLines(c, row) {
    var O = ' \u03a9', X = ' \u00d7 ';
    return [row ? 'Total resistance = ' + c.R.map(fmt).join(' + ') + ' ' + eqs(c.total) + O : '1 \u00f7 R = ' + c.R.map(function (r) { return '1/' + fmt(r); }).join(' + ') + ', so R ' + eqs(c.total) + O, 'Current = V \u00f7 R = ' + fmt(c.V) + ' \u00f7 ' + fmt(c.total) + ' ' + eqs(c.I) + ' A']
      .concat(c.each.map(function (e, i) { return row ? 'Across ' + fmt(c.R[i]) + O + ':  V = ' + fmt(e.i) + X + fmt(c.R[i]) + ' ' + eqs(e.v) + ' V' : 'Through ' + fmt(c.R[i]) + O + ':  I = ' + fmt(c.V) + ' \u00f7 ' + fmt(c.R[i]) + ' ' + eqs(e.i) + ' A'; }), ['Power = V \u00d7 I ' + eqs(c.V * c.I) + ' W']);
  }
  /* A converging lens: focal length, then how far away the object is. */
  function lens(t) { var n = numbers(t); if (n.length !== 2 || n.some(function (v) { return v <= 0 || v > 1000; }) || n[1] / n[0] > 6 || n[1] / n[0] < 0.2) throw new Error('Type the focal length and the object distance, such as 10, 30.'); var v = n[0] === n[1] ? Infinity : n[0] * n[1] / (n[1] - n[0]); return { f: n[0], u: n[1], v: v, m: -v / n[1] }; }

  /* ---------- what there is ---------- */
  var SYM = ['Cell', 'Battery', 'Lamp', 'Resistor', 'Switch (open)', 'Switch (closed)', 'Ammeter', 'Voltmeter', 'Variable resistor', 'Fuse', 'Diode', 'LED', 'Thermistor', 'LDR', 'Motor'];
  function item(tab, id, name, w, h, more) { return Object.assign({ tab: tab, id: id, name: name, w: w, h: h }, more); }
  var LIST = [
    item('Physics', 'drycell', 'Dry cell', 640, 560, { names: 1, facts: ['A dry cell turns chemical energy into electrical energy', 'The zinc case is the negative terminal', 'The carbon rod carries charge to the positive cap', 'The paste is the electrolyte: it lets ions move', 'One cell gives about 1.5 V'] }),
    item('Physics', 'torch', 'Torch circuit', 720, 460, { names: 1, flip: [['v', 'Swap + and \u2212'], ['n', 'Electrons']], run: 'Switch on', facts: ['Closing the switch completes the circuit', 'Current flows from + to \u2212 around the circuit', 'In the wire, electrons move the other way', 'The lamp turns electrical energy into light and heat'] }),
    item('Physics', 'series', 'Series circuit', 760, 460, { flip: [['v', 'Swap + and \u2212'], ['n', 'Electrons']], o: '6 V, 2, 4', hint: 'Volts, then ohms', run: 'Switch on' }),
    item('Physics', 'parallel', 'Parallel circuit', 760, 460, { flip: [['v', 'Swap + and \u2212'], ['n', 'Electrons']], o: '6 V, 2, 4', hint: 'Volts, then ohms', run: 'Switch on' }),
    item('Physics', 'wave', 'Wave', 760, 380, { names: 1, run: 'Move', facts: ['Wave speed = frequency \u00d7 wavelength', 'Amplitude: from the middle to a crest', 'Wavelength: from one crest to the next', 'In a transverse wave the particles move at right angles to the wave'] }),
    item('Physics', 'lens', 'Converging lens', 800, 440, { names: 1, o: '10, 30', hint: 'Focal length, object distance' })
  ].concat(SYM.map(function (s) { return item('Physics', 'sym', s, 190, 130, { o: s, names: 1, quarter: 1 }); }), [
    item('Chemistry', 'atom', 'Atom', 460, 460, { o: 'Na', hint: 'Element, such as Na', run: 'Move' }),
    item('Chemistry', 'molecule', 'Molecule', 420, 360, { o: 'H2O', hint: 'Such as CO2 or CH4', names: 1, run: 'Spin', turn: 1 }),
    item('Chemistry', 'elements', 'First 20 elements', 900, 520, {}),
    item('Chemistry', 'electrolysis', 'Electrolysis', 720, 540, { names: 1, flip: [['v', 'Swap + and \u2212']], run: 'Switch on', facts: ['Positive ions go to the cathode (\u2212) and gain electrons', 'Negative ions go to the anode (+) and lose electrons', 'The electrolyte must be molten or dissolved, so the ions can move'] }),
    item('Chemistry', 'heating', 'Heating a beaker', 560, 640, { names: 1, run: 'Light it', facts: ['The gauze spreads the heat evenly', 'Use the blue flame for heating and the yellow flame for safety'] }),
    item('Chemistry', 'filter', 'Filtration', 520, 620, { names: 1, facts: ['The residue is the solid left in the paper', 'The filtrate is the liquid that passes through', 'It separates an insoluble solid from a liquid'] }),
    item('Chemistry', 'ph', 'pH scale', 860, 210, { facts: ['pH 0 to 6 is acidic, 7 is neutral, 8 to 14 is alkaline', 'Acid + alkali \u2192 salt + water', 'H\u207a + OH\u207b \u2192 H\u2082O'] }),
    item('Chemistry', 'beaker', 'Beaker', 220, 240, {}), item('Chemistry', 'flask', 'Conical flask', 220, 260, {}), item('Chemistry', 'tube', 'Test tube', 90, 280, {}), item('Chemistry', 'measure', 'Measuring cylinder', 130, 320, {}), item('Chemistry', 'bunsen', 'Bunsen burner', 180, 340, { run: 'Light it' }),
    item('Biology', 'animal', 'Animal cell', 800, 520, { names: 1, facts: ['Nucleus: holds DNA and controls the cell', 'Cytoplasm: where most reactions happen', 'Cell membrane: controls what goes in and out', 'Mitochondria: release energy by respiration', 'Ribosomes: make proteins'] }),
    item('Biology', 'plant', 'Plant cell', 800, 560, { names: 1, facts: ['Only in plant cells: cell wall, chloroplasts, large vacuole', 'Cell wall: made of cellulose, gives strength', 'Chloroplasts: absorb light for photosynthesis', 'Vacuole: cell sap keeps the cell firm'] }),
    item('Biology', 'bacterium', 'Bacterium', 800, 420, { names: 1, facts: ['A prokaryotic cell: it has no nucleus', 'Its DNA is one loop, with small rings called plasmids', 'The flagellum lets it move'] }),
    item('Biology', 'neuron', 'Nerve cell', 860, 400, { names: 1, run: 'Send signal', facts: ['Dendrites receive signals from other nerve cells', 'The axon carries the electrical impulse', 'The myelin sheath insulates the axon and speeds it up'] }),
    item('Biology', 'dna', 'DNA', 340, 560, { names: 1, run: 'Spin', facts: ['DNA is a double helix: two strands twisted together', 'A pairs with T, and C pairs with G', 'A gene is a section of DNA that codes for a protein'] })
  ]);
  /* Other files (iboard-chem.js, iboard-bio.js, iboard-physics.js, iboard-formulas.js) add diagrams here.
     An item may have: o + hint + check(text) -> tidied text; more(f) -> facts; title(f) -> name;
     flip: [[flag, label]] buttons that switch something, such as the polarity (v) or the poles (n); say: other names to type. */
  function add(items, draws) { items.forEach(function (i) { var at = LIST.findIndex(function (k) { return k.id === i.id; }); if (at < 0) LIST.push(i); else LIST[at] = Object.assign({}, LIST[at], i); }); Object.assign(DRAW, draws); }
  /* More room round a diagram for its labels: { id: [left, top, right, bottom] } */
  function widen(map) { LIST.forEach(function (i) { var m = map[i.id]; if (m) { i.dx = m[0]; i.dy = m[1]; i.w += m[0] + m[2]; i.h += m[1] + m[3]; } }); }
  function info(f) { return LIST.filter(function (i) { return i.id === f.id && (f.id !== 'sym' || i.o === f.o); })[0]; }
  function make(i, o) { var f = { k: 'sci', id: i.id, x: 0, y: 0, z: Math.min(1.25, 540 / i.h, 860 / i.w), c: o.c, w: 4 }; if (i.o) f.o = i.o; if (i.names) f.l = 1; if (i.turn) { f.a = 0.5; f.e = 0.25; } return f; }
  /* These two look best with one hydrogen at the back. */
  function face(f) { if (/^(CH4|NH3)$/.test(f.o)) f.a = 1.75; return f; }
  function size(f) { var i = info(f); return f.q % 2 ? [i.h * f.z, i.w * f.z] : [i.w * f.z, i.h * f.z]; }
  /* What someone typed for a diagram, checked. */
  function option(id, t) {
    var it = LIST.filter(function (k) { return k.id === id; })[0]; if (it && it.check) return it.check(String(t));
    if (id === 'atom') { var e = element(t); if (!e) throw new Error('Type one of the first 20 elements, such as Na or sodium.'); return e.s; }
    if (id === 'molecule') { var m = molecule(t); if (!m) throw new Error('These can be shown: ' + Object.keys(MOL).map(low).join(', ')); return m; }
    if (id === 'series' || id === 'parallel') { var c = circuit(t, id === 'series'); return fmt(c.V) + ' V, ' + c.R.map(fmt).join(', '); }
    if (id === 'lens') { var l = lens(t); return fmt(l.f) + ', ' + fmt(l.u); }
    throw new Error('This diagram has nothing to set.');
  }
  function set(f, t) { var g = Object.assign({}, f, { o: option(f.id, t) }); return f.id === 'molecule' ? face(g) : g; }
  function words(lines, o) { return { k: 'text', c: DARK, w: 3, x: 0, y: 0, z: 28, t: lines }; }
  /* One line of typing to a diagram, or null when it is not science. */
  function command(text, o) {
    var t = String(text || '').trim(), s = t.toLowerCase().replace(/\s+/g, ' '), m, i;
    function by(id, opt) { var f = make(LIST.filter(function (k) { return k.id === id; })[0], o); return opt === undefined ? f : set(f, opt); }
    if (/[A-Z]/.test(t) && !/[xy]/.test(t) && isReaction(t)) return words(balance(t).lines, o);
    if ((m = s.match(/^(series|parallel)(?: circuit)?\s+(.*\d.*)$/))) return by(m[1], m[2]);
    if ((m = s.match(/^(?:converging )?lens\s+(.*\d.*)$/))) return by('lens', m[1]);
    if ((m = t.match(/^atom\s+(?:of\s+)?(\w+)$/i)) || (m = t.match(/^(\w+)\s+atom$/i))) return by('atom', m[1]);
    if ((m = t.match(/^molecule\s+(?:of\s+)?(.+)$/i))) return by('molecule', m[1]);
    i = LIST.filter(function (k) { return k.name.toLowerCase() === s || k.name.toLowerCase().replace(/ /g, '') === s.replace(/ /g, ''); })[0]; if (i) return make(i, o);
    i = LIST.filter(function (k) { return (k.say || []).indexOf(s) !== -1; })[0]; if (i) return make(i, o);
    var hit = null; LIST.forEach(function (k) { if (!k.check) return; [k.name.toLowerCase()].concat(k.say || []).forEach(function (n) { if (s.indexOf(n + ' ') === 0 && (!hit || n.length > hit[1])) hit = [k, n.length]; }); });
    if (hit) return set(make(hit[0], o), t.replace(/\s+/g, ' ').slice(hit[1]).replace(/^\s*(of|:)?\s*/i, ''));
    if (typeof IBoardFormulas !== 'undefined') { m = IBoardFormulas.command(t); if (m) return words(m, o); }
    if (MOL[t] || (s.length > 3 && molecule(t))) return by('molecule', t);
    if (s.length > 2 && element(t)) return by('atom', t);
    for (i = 0; i < LIST.length; i++) if (LIST[i].free) { try { return set(make(LIST[i], o), t); } catch (e) { /* not one of these */ } }
    if (/^[A-Z]/.test(t) && !/[xy]/.test(t) && formula(t)) return element(t) && element(t).s === t ? by('atom', t) : words(massLines(t), o);
    return null;
  }
  function facts(f) {
    var i = info(f), e, l; if (i && i.more) return i.more(f);
    if (f.id === 'series' || f.id === 'parallel') return circuitLines(circuit(f.o, f.id === 'series'), f.id === 'series');
    if (f.id === 'atom') { e = element(f.o); l = shells(e.z); return [e.name + ' (' + e.s + ')', 'Protons = ' + e.z + ',  electrons = ' + e.z, 'Neutrons = ' + (e.z + neutrons(e)) + ' \u2212 ' + e.z + ' = ' + neutrons(e), 'Electrons in shells: ' + l.join(', ')].concat(l[l.length - 1] === 8 || e.s === 'He' ? ['Full outer shell, so it hardly reacts'] : [l[l.length - 1] + ' in the outer shell']); }
    if (f.id === 'molecule') return [MOL[f.o][0]].concat(massLines(f.o));
    if (f.id === 'lens') { l = lens(f.o); return ['1/f = 1/u + 1/v', '1/v = 1/' + fmt(l.f) + ' \u2212 1/' + fmt(l.u)].concat(l.v === Infinity ? ['The rays leave parallel, so there is no image'] : ['v ' + eqs(l.v) + ' cm', 'Magnification ' + eqs(Math.abs(l.m)), l.v > 0 ? 'The image is real and upside down' : 'The image is virtual, upright and magnified']); }
    return (i && i.facts) || [];
  }
  function valid(f) {
    function n(v, a, b) { return typeof v === 'number' && isFinite(v) && v >= a && v <= b; }
    if (!info(f) || !n(f.x, -5000, 5000) || !n(f.y, -5000, 5000) || !n(f.z, 0.02, 20) || (f.a !== undefined && !n(f.a, -1e4, 1e4)) || (f.e !== undefined && !n(f.e, -2, 2)) || (f.q !== undefined && !n(f.q, 0, 3)) || (f.v !== undefined && !n(f.v, 0, 1)) || (f.n !== undefined && !n(f.n, 0, 1))) return false;
    if (f.o === undefined) return !info(f).o; if (typeof f.o !== 'string' || f.o.length > 120) return false;
    if (f.id === 'sym') return true; try { return option(f.id, f.o) === f.o; } catch (e) { return false; }
  }

  /* ---------- painting helpers. h: { font(x, size, weight), label(x, text, x, y, size, colour, align) } ---------- */
  function line(x, p, colour, w, dash) { x.beginPath(); for (var i = 0; i < p.length; i += 2) x[i ? 'lineTo' : 'moveTo'](p[i], p[i + 1]); x.strokeStyle = colour || DARK; x.lineWidth = w || 4; x.lineCap = x.lineJoin = 'round'; x.setLineDash(dash || []); x.stroke(); x.setLineDash([]); }
  function shape(x, fill, edge, w) { if (fill) { x.fillStyle = fill; x.fill(); } if (edge) { x.strokeStyle = edge; x.lineWidth = w || 4; x.lineJoin = 'round'; x.stroke(); } }
  function rect(x, a, b, w, h, r, fill, edge, lw) { r = Math.min(r, w / 2, h / 2); x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); shape(x, fill, edge, lw); }
  function oval(x, a, b, rx, ry, fill, edge, lw, turn) { x.beginPath(); x.ellipse(a, b, rx, ry, turn || 0, 0, T); shape(x, fill, edge, lw); }
  function arrow(x, a, b, c, d, colour, w) { var t = Math.atan2(d - b, c - a), s = 9 + (w || 3) * 1.6; line(x, [a, b, c, d], colour, w || 3); x.beginPath(); x.moveTo(c + Math.cos(t) * 4, d + Math.sin(t) * 4); x.lineTo(c - s * Math.cos(t - 0.45), d - s * Math.sin(t - 0.45)); x.lineTo(c - s * Math.cos(t + 0.45), d - s * Math.sin(t + 0.45)); x.closePath(); shape(x, colour); }
  /* A name with a thin line to the part. Hidden when names are off, so a class can be asked. */
  function names(x, f, h, list) { if (h.names) return h.names(x, list); if (!f.l) return; list.forEach(function (n) { var left = n[1] < n[3]; line(x, [n[1] + (left ? 6 : -6), n[2], n[3], n[4]], SOFT, 1.8); oval(x, n[3], n[4], 4, 4, SOFT); h.label(x, n[0], n[1], n[2], 21, DARK, left ? 'right' : 'left'); }); }
  /* Dots moving along a wire. The gap stays the same, so more current looks faster. */
  function flow(x, path, speed, time, colour) {
    var len = [], total = 0, i; for (i = 2; i < path.length; i += 2) { var l = Math.hypot(path[i] - path[i - 2], path[i + 1] - path[i - 1]); len.push(l); total += l; }
    for (var d = (time * speed) % 44; d < total; d += 44) { var r = d; for (i = 0; r > len[i]; i++) r -= len[i]; var k = r / len[i], j = 2 * i; oval(x, path[j] + (path[j + 2] - path[j]) * k, path[j + 1] + (path[j + 3] - path[j + 1]) * k, 6, 6, colour || '#F0A92E', '#fff', 1.5); }
  }
  function lamp(x, a, b, r, glow) { if (glow > 0) { var g = x.createRadialGradient(a, b, r * 0.3, a, b, r * (1.6 + glow)); g.addColorStop(0, 'rgba(255,205,60,' + (0.35 + 0.6 * glow) + ')'); g.addColorStop(1, 'rgba(255,205,60,0)'); oval(x, a, b, r * (1.6 + glow), r * (1.6 + glow), g); } oval(x, a, b, r, r, glow > 0 ? '#ffeaa0' : '#fff', DARK, 4); var k = r * 0.707; line(x, [a - k, b - k, a + k, b + k]); line(x, [a - k, b + k, a + k, b - k]); }
  function meter(x, h, a, b, t) { oval(x, a, b, 28, 28, '#fff', DARK, 4); h.label(x, t, a, b + 1, 28, DARK); }
  function bubbles(x, a, b, w, top, n, time, colour) { for (var i = 0; i < n; i++) { var k = ((time * 0.5 + i * 0.618) % 1), s = 3 + (i * 7) % 5; oval(x, a + w * ((i * 0.37) % 1) + Math.sin(time * 3 + i) * 3, b - (b - top) * k, s, s, 'rgba(255,255,255,.75)', colour || '#5b9bd0', 1.6); } }
  function flame(x, a, b, s, time) { var k = 1 + 0.06 * Math.sin(time * 11), j = 3 * Math.sin(time * 7); [['rgba(47,111,222,.45)', 1], ['rgba(120,190,255,.85)', 0.55]].forEach(function (p) { var m = s * p[1]; x.beginPath(); x.moveTo(a - 0.3 * m, b); x.quadraticCurveTo(a - 0.42 * m, b - 0.7 * m, a + j, b - 1.6 * m * k); x.quadraticCurveTo(a + 0.42 * m, b - 0.7 * m, a + 0.3 * m, b); x.closePath(); shape(x, p[0]); }); }
  function water(x, pts, fill) { x.beginPath(); for (var i = 0; i < pts.length; i += 2) x[i ? 'lineTo' : 'moveTo'](pts[i], pts[i + 1]); x.closePath(); shape(x, fill || 'rgba(91,155,208,.38)'); }
  function spinning(f, p, time) { var a = f.a + (f.r ? time * 0.9 : 0), ca = Math.cos(a), sa = Math.sin(a), ce = Math.cos(f.e), se = Math.sin(f.e), X = p[0] * ca + p[2] * sa, Z = -p[0] * sa + p[2] * ca; return [X, p[1] * ce - Z * se, p[1] * se + Z * ce]; }

  var DRAW = {
    drycell: function (x, f, h) {
      rect(x, 70, 70, 240, 440, 16, '#d9a441', DARK); rect(x, 88, 84, 204, 412, 8, '#b9c3c7', DARK, 3); rect(x, 108, 104, 164, 372, 4, '#f3ead2', DARK, 2); rect(x, 128, 124, 124, 334, 4, '#5c5f63', DARK, 2);
      for (var i = 0; i < 90; i++) oval(x, 134 + (i * 47) % 112, 132 + (i * 83) % 318, 2, 2, i % 2 ? '#7b7f84' : '#3e4145');
      rect(x, 174, 60, 32, 380, 4, '#1f2324', DARK, 2); rect(x, 88, 84, 204, 24, 4, '#8a5a3c', DARK, 2); rect(x, 174, 66, 32, 44, 0, '#1f2324'); rect(x, 156, 34, 68, 36, 8, '#dfe5e6', DARK, 3); rect(x, 82, 496, 216, 16, 4, '#dfe5e6', DARK, 3);
      h.label(x, '+', 190, 16, 34, RED); h.label(x, '\u2212', 190, 536, 34, BLUE);
      names(x, f, h, [['Metal cap (+)', 370, 40, 218, 50], ['Seal', 370, 96, 280, 96], ['Carbon rod', 370, 160, 192, 180], ['Manganese dioxide', 370, 226, 236, 240], ['and carbon powder', 370, 252, 236, 256], ['Ammonium chloride paste', 370, 320, 262, 330], ['Zinc case (\u2212)', 370, 390, 282, 396], ['Outer cover', 370, 450, 302, 450], ['Metal base', 370, 512, 290, 505]]);
    },
    torch: function (x, f, h, time) {
      var on = f.r, path = [500, 360, 640, 360, 640, 110, 400, 110, 320, 110, 80, 110, 80, 360, 230, 360];
      line(x, [500, 360, 640, 360, 640, 110, 392, 110], DARK, 6); line(x, [328, 110, 80, 110, 80, 360, 230, 360], DARK, 6);
      rect(x, 230, 318, 236, 84, 12, '#2f8f83', DARK); rect(x, 400, 318, 66, 84, 12, '#d9a441', DARK); rect(x, 466, 340, 20, 40, 5, '#dfe5e6', DARK, 3); line(x, [486, 360, 500, 360], DARK, 6); h.label(x, f.v ? '\u2212' : '+', 433, 360, 40, DARK); h.label(x, f.v ? '+' : '\u2212', 256, 360, 40, DARK); h.label(x, '1.5 V', 332, 361, 26, DARK);
      if (on) { var g = x.createRadialGradient(360, 60, 10, 360, 60, 120); g.addColorStop(0, 'rgba(255,205,60,.95)'); g.addColorStop(1, 'rgba(255,205,60,0)'); oval(x, 360, 60, 120, 120, g); }
      oval(x, 360, 56, 42, 42, on ? '#fff0a8' : '#eef3f4', DARK); line(x, [346, 92, 350, 56, 356, 66, 360, 54, 364, 66, 370, 56, 374, 92], on ? '#e08a00' : SOFT, 3); rect(x, 338, 92, 44, 38, 6, '#b9c3c7', DARK, 3); line(x, [340, 104, 380, 104], DARK, 2); line(x, [340, 116, 380, 116], DARK, 2);
      x.beginPath(); x.rect(70, 200, 20, 80); shape(x, '#fff'); oval(x, 80, 200, 8, 8, '#fff', DARK); oval(x, 80, 280, 8, 8, '#fff', DARK); line(x, on ? [80, 272, 80, 208] : [80, 272, 36, 214], '#c98a1b', 7);
      current(x, f, path, 70, time, 240); key(x, f, h, 360, 180);
      names(x, f, h, [['Lamp', 470, 40, 398, 50], ['Switch', 130, 240, on ? 86 : 62, 246], ['Dry cell', 350, 440, 350, 398], ['Wire', 590, 300, 634, 300]]);
    },
    series: function (x, f, h, time) { board(x, f, h, time, true); },
    parallel: function (x, f, h, time) { board(x, f, h, time, false); },
    wave: function (x, f, h, time) {
      var m = 190, A = 100, L = 240, s = f.r ? time * 1.6 : 0; line(x, [40, m, 725, m], SOFT, 2, [8, 8]); arrow(x, 725, m, 740, m, SOFT, 2);
      var p = []; for (var i = 0; i <= 660; i += 6) p.push(40 + i, m - A * Math.sin(i / L * T - s)); line(x, p, f.c, 6);
      if (f.r) { oval(x, 340, m - A * Math.sin(300 / L * T - s), 11, 11, RED, '#fff', 3); arrow(x, 620, 40, 710, 40, SOFT, 4); }
      if (f.l && !f.r) { arrow(x, 100, m, 100, m - A + 6, RED, 3); h.label(x, 'Amplitude', 114, m - 44, 21, RED, 'left'); arrow(x, 220, 66, 102, 66, BLUE, 3); arrow(x, 220, 66, 338, 66, BLUE, 3); h.label(x, 'Wavelength', 220, 44, 21, BLUE); h.label(x, 'Crest', 580, 66, 21, DARK); h.label(x, 'Trough', 280, 318, 21, DARK); }
    },
    lens: function (x, f, h) {
      var l = lens(f.o), far = l.v !== Infinity && Math.abs(l.v) < 8 * l.f ? Math.abs(l.v) : 2 * l.f, k = 350 / Math.max(l.u, far, 2 * l.f), m = 220, X = 400, H = Math.min(80, 165 / Math.max(1, Math.abs(l.m) < 20 ? Math.abs(l.m) : 1)), U = X - l.u * k, F = l.f * k, hi = l.v === Infinity ? 0 : H * Math.abs(l.m), V = l.v > 0 ? X + l.v * k : X + l.v * k;
      x.beginPath(); x.rect(0, 0, 800, 440); x.clip();
      line(x, [20, m, 780, m], SOFT, 2); x.beginPath(); x.moveTo(X, m - 185); x.quadraticCurveTo(X + 36, m, X, m + 185); x.quadraticCurveTo(X - 36, m, X, m - 185); x.closePath(); shape(x, 'rgba(91,155,208,.3)', '#4a86bd', 3);
      [-1, 1].forEach(function (s) { oval(x, X + s * F, m, 6, 6, DARK); h.label(x, 'F', X + s * F, m + 24, 21, DARK); });
      var end = 780, s1 = H / F, s2 = H / (l.u * k); /* the ray through F, and the one straight through the middle */
      line(x, [U, m - H, X, m - H, end, m - H + s1 * (end - X)].map(function (v, i) { return i % 2 ? Math.min(v, m + 1e4) : v; }), '#F0A92E', 3); line(x, [U, m - H, end, m - H + s2 * (end - U)], '#E0762E', 3);
      if (l.v < 0) { line(x, [X, m - H, V, m - hi], '#F0A92E', 2, [7, 7]); line(x, [U, m - H, V, m - hi], '#E0762E', 2, [7, 7]); }
      arrow(x, U, m, U, m - H, RED, 5); if (l.v !== Infinity) arrow(x, V, m, V, l.v > 0 ? m + hi : m - hi, BLUE, 5);
      if (f.l) { h.label(x, 'Object', U, m + 26, 21, RED); if (l.v !== Infinity) h.label(x, 'Image', V, l.v > 0 ? m - 22 : m + 26, 21, BLUE); }
    },
    sym: function (x, f, h) {
      var m = 55, a = 95, t = f.o, box = function () { rect(x, a - 40, m - 16, 80, 32, 0, '#fff', DARK); }, wire = function (r) { x.fillStyle = '#fff'; x.fillRect(a - r, m - 7, 2 * r, 14); /* a wire it was put on */ line(x, [5, m, a - r, m]); line(x, [a + r, m, 185, m]); }, plate = function (p, big) { line(x, [p, m - (big ? 32 : 17), p, m + (big ? 32 : 17)], DARK, big ? 4 : 7); };
      if (t === 'Cell') { wire(9); plate(a - 9, 1); plate(a + 9); } if (t === 'Battery') { wire(34); plate(a - 34, 1); plate(a - 18); line(x, [a - 12, m, a + 12, m], DARK, 3, [4, 7]); plate(a + 18, 1); plate(a + 34); }
      if (t === 'Lamp') { wire(28); lamp(x, a, m, 28, f.r ? 0.9 : 0); } if (t === 'Ammeter' || t === 'Voltmeter' || t === 'Motor') { wire(28); meter(x, h, a, m, t[0]); }
      if (/^Switch/.test(t)) { wire(36); line(x, t === 'Switch (open)' ? [a - 36, m, a + 26, m - 34] : [a - 36, m, a + 36, m]); oval(x, a - 36, m, 6, 6, '#fff', DARK); oval(x, a + 36, m, 6, 6, '#fff', DARK); }
      if (/esistor|LDR|Thermistor/.test(t)) { wire(40); box(); } if (t === 'Variable resistor') arrow(x, a - 34, m + 34, a + 34, m - 34, DARK, 3.5); if (t === 'Thermistor') line(x, [a - 48, m + 32, a - 32, m + 32, a + 30, m - 32]);
      if (t === 'LDR') { oval(x, a, m, 50, 42, null, DARK, 3.5); arrow(x, a - 62, m - 52, a - 40, m - 30, DARK, 3); arrow(x, a - 42, m - 55, a - 22, m - 34, DARK, 3); } if (t === 'Fuse') { wire(40); box(); line(x, [a - 40, m, a + 40, m]); }
      if (t === 'Diode' || t === 'LED') { line(x, [5, m, 185, m]); x.beginPath(); x.moveTo(a - 20, m - 24); x.lineTo(a - 20, m + 24); x.lineTo(a + 20, m); x.closePath(); shape(x, '#fff', DARK); line(x, [a + 20, m - 24, a + 20, m + 24]); if (t === 'LED') { arrow(x, a + 4, m - 28, a + 22, m - 48, DARK, 3); arrow(x, a + 24, m - 26, a + 42, m - 46, DARK, 3); } }
      if (f.l) { x.translate(a, m); x.rotate(-(f.q || 0) * T / 4); var k = f.q % 2; h.label(x, t, k ? 46 : 0, k ? 0 : 60, 20, DARK, k ? 'left' : 'center'); }
    },
    atom: function (x, f, h, time) {
      var e = element(f.o), s = shells(e.z), c = 230; s.forEach(function (n, i) { var r = 74 + i * (s.length > 3 ? 42 : 50); oval(x, c, c, r, r, null, 'rgba(47,111,222,.45)', 3); for (var k = 0; k < n; k++) { var pair = Math.floor(k / 2) / Math.ceil(n / 2) * T + (k % 2 ? 0.075 : -0.075) * (74 / r) * 2 - T / 4 + (f.r ? time * (1.5 / (i + 1)) * (i % 2 ? -1 : 1) : 0); oval(x, c + r * Math.cos(pair), c + r * Math.sin(pair), 9.5, 9.5, BLUE, '#fff', 2); } });
      oval(x, c, c, 48, 48, '#fde3df', RED, 3); h.label(x, e.s, c, c - 18, 30, DARK); h.font(x, 16, 700); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = DARK; x.fillText(e.z + ' p', c, c + 9); x.fillText(neutrons(e) + ' n', c, c + 28);
    },
    molecule: function (x, f, h, time) {
      var m = MOL[f.o], R = Math.max.apply(null, m[1].map(function (a) { return Math.hypot(a[1], a[2], a[3]) + PAINT[a[0]][1]; })), k = 150 / Math.max(R, 1.1), P = m[1].map(function (a) { var q = spinning(f, [a[1], a[2], a[3]], time); return [210 + q[0] * k, 165 + q[1] * k, q[2], a[0]]; });
      var all = P.map(function (p) { return { d: p[2] + 0.2, p: p }; }).concat(m[2].map(function (b) { return { d: (P[b[0]][2] + P[b[1]][2]) / 2, b: b }; })).sort(function (a, b) { return a.d - b.d; });
      all.forEach(function (o) {
        if (o.p) { var r = PAINT[o.p[3]][1] * k * (1 + 0.06 * o.p[2]), g = x.createRadialGradient(o.p[0] - r * 0.35, o.p[1] - r * 0.4, r * 0.1, o.p[0], o.p[1], r); g.addColorStop(0, '#fff'); g.addColorStop(0.35, PAINT[o.p[3]][0]); g.addColorStop(1, PAINT[o.p[3]][0]); oval(x, o.p[0], o.p[1], r, r, g, DARK, 2); if (f.l) h.label(x, o.p[3], o.p[0], o.p[1] + 1, Math.max(15, r * 0.7), DARK); return; }
        var a = P[o.b[0]], c = P[o.b[1]], n = o.b[2] || 1, l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, nx = -(c[1] - a[1]) / l * k * 0.17, ny = (c[0] - a[0]) / l * k * 0.17;
        /* from the skin of one atom to the skin of the other */
        var full = Math.hypot(l, (c[2] - a[2]) * k) || 1, ra = PAINT[a[3]][1] * k * 0.9 / full, rc = PAINT[c[3]][1] * k * 0.9 / full, A = [a[0] + (c[0] - a[0]) * ra, a[1] + (c[1] - a[1]) * ra], B = [c[0] - (c[0] - a[0]) * rc, c[1] - (c[1] - a[1]) * rc]; a = A; c = B;
        for (var i = 0; i < n; i++) { var s = i - (n - 1) / 2; line(x, [a[0] + nx * s, a[1] + ny * s, c[0] + nx * s, c[1] + ny * s], '#8b9a97', k * (n > 1 ? 0.1 : 0.16)); }
      });
      if (f.l) h.label(x, m[0] + ', ' + low(f.o), 210, 342, 24, DARK);
    },
    elements: function (x, f, h) {
      EL.forEach(function (e) {
        var s = shells(e.z), last = s[s.length - 1], col = e.s === 'He' ? 7 : last - 1, a = 10 + col * 110, b = 40 + (s.length - 1) * 118; if (e.s === 'H') col = 0;
        var metal = /^(Li|Be|Na|Mg|Al|K|Ca)$/.test(e.s), noble = /^(He|Ne|Ar)$/.test(e.s); rect(x, a, b, 104, 112, 8, noble ? '#e9e1fb' : metal ? '#dcefe9' : '#fdebd0', DARK, 2);
        x.fillStyle = DARK; x.textBaseline = 'middle'; h.font(x, 17, 700); x.textAlign = 'left'; x.fillText(e.z, a + 9, b + 17); x.textAlign = 'right'; x.fillText(e.m, a + 95, b + 17); x.textAlign = 'center'; h.font(x, 34, 800); x.fillText(e.s, a + 52, b + 48); h.font(x, 14, 600); x.fillText(e.name, a + 52, b + 77); x.fillStyle = SOFT; x.fillText(s.join(', '), a + 52, b + 97);
      });
      ['1', '2', '3', '4', '5', '6', '7', '0'].forEach(function (g, i) { h.label(x, g, 62 + i * 110, 18, 20, SOFT); });
      [['#dcefe9', 'Metal'], ['#fdebd0', 'Non-metal'], ['#e9e1fb', 'Noble gas']].forEach(function (k, i) { rect(x, 300 + i * 170, 440, 26, 26, 5, k[0], DARK, 2); h.label(x, k[1], 336 + i * 170, 454, 20, DARK, 'left'); });
    },
    electrolysis: function (x, f, h, time) {
      water(x, [184, 270, 536, 270, 536, 486, 184, 486]); line(x, [180, 210, 180, 490, 540, 490, 540, 210], DARK, 5);
      line(x, [260, 200, 260, 70, 350, 70], DARK, 4); line(x, [370, 70, 460, 70, 460, 200], DARK, 4); line(x, f.v ? [350, 54, 350, 86] : [350, 38, 350, 102], DARK, f.v ? 8 : 4); line(x, f.v ? [370, 38, 370, 102] : [370, 54, 370, 86], DARK, f.v ? 4 : 8);
      rect(x, 246, 190, 28, 240, 3, '#59605f', DARK, 3); rect(x, 446, 190, 28, 240, 3, '#59605f', DARK, 3); h.label(x, f.v ? '\u2212' : '+', 330, 44, 30, f.v ? BLUE : RED); h.label(x, f.v ? '+' : '\u2212', 392, 44, 30, f.v ? RED : BLUE); current(x, f, [350, 70, 260, 70, 260, 190], 60, time); current(x, f, [460, 190, 460, 70, 370, 70], 60, time);
      if (f.r) { bubbles(x, 224, 440, 18, 276, 9, time); bubbles(x, 478, 440, 18, 276, 9, time + 0.4); }
      [0, 1, 2].forEach(function (i) { var k = f.r ? (time * 0.18 + i / 3) % 1 : 0.35 + 0.1 * i, a = f.v ? 430 - 130 * k : 300 + 130 * k, b = f.v ? 300 + 130 * k : 430 - 130 * k, y = 316 + i * 56; oval(x, a, y, 15, 15, '#fde3df', RED, 2.5); h.label(x, '+', a, y, 20, RED); oval(x, b, y + 26, 15, 15, '#e0eafd', BLUE, 2.5); h.label(x, '\u2212', b, y + 26, 20, BLUE); });
      names(x, f, h, [[f.v ? 'Cathode (\u2212)' : 'Anode (+)', 150, 236, 250, 236], [f.v ? 'Anode (+)' : 'Cathode (\u2212)', 566, 236, 470, 236], ['Electrolyte', 566, 400, 516, 400], ['d.c. supply', 480, 26, 372, 46]]);
    },
    heating: function (x, f, h, time) {
      water(x, [184, 150, 356, 150, 356, 250, 184, 250]); if (f.r) bubbles(x, 200, 246, 140, 154, 12, time); line(x, [172, 90, 180, 98, 180, 252, 360, 252, 360, 90], DARK, 5); line(x, [140, 262, 400, 262], DARK, 6); for (var i = 0; i < 12; i++) line(x, [160 + i * 19, 258, 170 + i * 19, 266], SOFT, 2);
      line(x, [150, 266, 110, 600], DARK, 6); line(x, [390, 266, 430, 600], DARK, 6); if (f.r) flame(x, 270, 382, 66, time); rect(x, 254, 382, 32, 170, 3, '#c9d2d4', DARK, 3); rect(x, 248, 510, 44, 26, 5, '#d9a441', DARK, 3); rect(x, 200, 552, 140, 40, 8, '#59605f', DARK, 3); line(x, [200, 574, 60, 574, 40, 600], '#d9822b', 9); line(x, [40, 604, 500, 604], SOFT, 3);
      names(x, f, h, [['Beaker', 440, 120, 360, 130], ['Water', 440, 190, 330, 190], ['Gauze', 440, 254, 392, 262], ['Tripod', 460, 420, 410, 430], ['Bunsen burner', 380, 500, 288, 460]]);
    },
    filter: function (x, f, h) {
      water(x, [118, 100, 302, 100, 210, 214]); x.beginPath(); x.moveTo(108, 86); x.lineTo(210, 220); x.lineTo(312, 86); shape(x, null, '#a08c5b', 4); [[186, 178], [204, 192], [222, 180], [210, 168], [196, 164], [226, 166]].forEach(function (p) { oval(x, p[0], p[1], 8, 7, '#a5673f', DARK, 1.5); });
      line(x, [90, 70, 196, 232, 196, 340, 224, 326, 224, 232, 330, 70], DARK, 5); oval(x, 210, 372, 5, 8, 'rgba(91,155,208,.8)'); water(x, [151, 470, 269, 470, 300, 570, 120, 570]); line(x, [186, 330, 186, 380, 110, 576, 310, 576, 234, 380, 234, 330], DARK, 5);
      names(x, f, h, [['Mixture', 370, 110, 270, 120], ['Filter paper', 370, 160, 268, 150], ['Residue', 370, 210, 222, 182], ['Funnel', 370, 270, 226, 260], ['Filtrate', 370, 530, 260, 530]]);
    },
    ph: function (x, f, h) { ['#d62828', '#e5472d', '#ef6a30', '#f58c33', '#f9ae38', '#f8cf42', '#d9d94a', '#6fbf57', '#3fa77a', '#2f93a3', '#2f79b8', '#3a5fb5', '#4a48a8', '#573a99', '#5a2d86'].forEach(function (c, i) { rect(x, 10 + i * 56, 60, 54, 70, 6, c); h.label(x, String(i), 37 + i * 56, 96, 24, DARK); }); arrow(x, 330, 34, 14, 34, RED, 3); arrow(x, 540, 34, 846, 34, '#5a2d86', 3); h.label(x, 'More acidic', 180, 16, 20, RED); h.label(x, 'Neutral', 429, 34, 20, '#2f8f4e'); h.label(x, 'More alkaline', 690, 16, 20, '#5a2d86'); [['Stomach acid', 1.5], ['Vinegar', 3], ['Milk', 6.4], ['Soap', 9.5], ['Bleach', 12.6]].forEach(function (e) { var a = 37 + e[1] * 56; line(x, [a, 134, a, 156], SOFT, 2); h.label(x, e[0], a, 174, 19, DARK); }); },
    beaker: function (x) { water(x, [30, 110, 180, 110, 180, 226, 30, 226]); line(x, [14, 14, 28, 26, 28, 228, 182, 228, 182, 14], DARK, 5); [70, 110, 150, 190].forEach(function (y) { line(x, [28, y, 60, y], DARK, 2.5); }); },
    flask: function (x) { water(x, [70, 150, 150, 150, 200, 244, 20, 244]); line(x, [78, 14, 86, 20, 86, 96, 14, 244, 206, 244, 134, 96, 134, 20, 142, 14], DARK, 5); },
    tube: function (x) { x.beginPath(); x.moveTo(22, 130); x.lineTo(22, 236); x.arc(45, 236, 23, Math.PI, 0, true); x.lineTo(68, 130); x.closePath(); shape(x, 'rgba(91,155,208,.38)'); x.beginPath(); x.moveTo(12, 12); x.lineTo(20, 18); x.lineTo(20, 236); x.arc(45, 236, 25, Math.PI, 0, true); x.lineTo(70, 18); x.lineTo(78, 12); shape(x, null, DARK, 5); },
    measure: function (x) { water(x, [36, 130, 94, 130, 94, 284, 36, 284]); line(x, [24, 12, 34, 22, 34, 286, 96, 286, 96, 12], DARK, 5); line(x, [10, 304, 120, 304, 96, 286, 34, 286, 10, 304], DARK, 5); for (var i = 0; i < 12; i++) line(x, [34, 50 + i * 20, i % 2 ? 50 : 62, 50 + i * 20], DARK, 2.5); },
    bunsen: function (x, f, h, time) { if (f.r) flame(x, 90, 130, 72, time); rect(x, 74, 130, 32, 150, 3, '#c9d2d4', DARK, 4); rect(x, 66, 240, 48, 28, 5, '#d9a441', DARK, 4); rect(x, 20, 282, 140, 42, 8, '#59605f', DARK, 4); },
    animal: function (x, f, h) {
      x.beginPath(); x.moveTo(230, 110); x.bezierCurveTo(330, 20, 520, 50, 580, 150); x.bezierCurveTo(650, 270, 590, 430, 460, 460); x.bezierCurveTo(340, 490, 220, 460, 180, 350); x.bezierCurveTo(150, 260, 160, 170, 230, 110); x.closePath(); shape(x, '#fdeee6', '#d9826a', 7);
      oval(x, 400, 250, 92, 84, '#c9b6ec', '#7B4FD6', 4); oval(x, 424, 236, 28, 26, '#7B4FD6'); mito(x, 270, 180, 0.5); mito(x, 520, 370, -0.6); mito(x, 280, 385, -0.2); dots(x, [[340, 130], [365, 118], [500, 160], [525, 185], [540, 260], [230, 290], [250, 310], [380, 400], [410, 412], [440, 395]]);
      names(x, f, h, [['Cell membrane', 150, 90, 214, 126], ['Cytoplasm', 150, 240, 214, 250], ['Mitochondrion', 150, 420, 262, 388], ['Nucleus', 650, 170, 484, 226], ['Ribosomes', 650, 270, 542, 262], ['Nucleolus', 650, 90, 430, 224]]);
    },
    plant: function (x, f, h) {
      rect(x, 180, 40, 440, 480, 34, '#cfe8b9', '#5d9b3f', 14); rect(x, 196, 56, 408, 448, 26, '#eef8e4', '#d9826a', 4); x.beginPath(); x.moveTo(300, 180); x.bezierCurveTo(400, 130, 540, 180, 540, 280); x.bezierCurveTo(540, 400, 460, 440, 370, 420); x.bezierCurveTo(260, 390, 240, 220, 300, 180); x.closePath(); shape(x, '#cfe4f7', '#5b9bd0', 4);
      oval(x, 290, 116, 56, 42, '#c9b6ec', '#7B4FD6', 4); oval(x, 302, 110, 16, 14, '#7B4FD6'); [[430, 100, 0.1], [545, 140, 0.9], [566, 330, 1.5], [510, 462, -0.2], [240, 440, 0.8], [232, 260, 1.5]].forEach(function (c) { x.save(); x.translate(c[0], c[1]); x.rotate(c[2]); oval(x, 0, 0, 36, 20, '#5fb04a', '#3c7a2c', 3); [-16, -4, 8].forEach(function (g) { rect(x, g, -9, 9, 18, 2, '#3c7a2c'); }); x.restore(); }); mito(x, 360, 466, 0.1); dots(x, [[380, 82], [226, 180], [240, 340], [440, 470], [575, 230], [580, 420]]);
      names(x, f, h, [['Cell wall', 150, 80, 180, 96], ['Cell membrane', 150, 150, 197, 160], ['Cytoplasm', 150, 380, 216, 370], ['Mitochondrion', 150, 500, 340, 466], ['Nucleus', 660, 60, 336, 100], ['Chloroplast', 660, 150, 566, 156], ['Vacuole (cell sap)', 660, 270, 500, 280], ['Ribosomes', 660, 420, 584, 420]]);
    },
    bacterium: function (x, f, h) {
      var p = [], i; for (i = 0; i <= 40; i++) p.push(560 + i * 4.4, 210 + 22 * Math.sin(i / 5)); line(x, p, '#5d9b3f', 6); rect(x, 200, 120, 370, 180, 90, '#cfe8b9', '#5d9b3f', 12); rect(x, 212, 132, 346, 156, 78, '#f1f8e8', '#d9826a', 4);
      p = []; for (i = 0; i <= 120; i++) { var t = i / 120 * T; p.push(370 + (95 + 14 * Math.sin(7 * t)) * Math.cos(t), 212 + (38 + 9 * Math.cos(6 * t)) * Math.sin(t)); } line(x, p, '#7B4FD6', 5); oval(x, 505, 180, 15, 15, null, RED, 4); oval(x, 252, 220, 13, 13, null, RED, 4); dots(x, [[290, 160], [320, 268], [440, 266], [470, 250], [520, 230], [250, 180], [420, 152]]);
      names(x, f, h, [['Cell wall', 160, 90, 232, 136], ['Cell membrane', 160, 200, 214, 206], ['Plasmid', 160, 320, 248, 234], ['DNA loop', 420, 370, 400, 252], ['Ribosomes', 620, 330, 474, 254], ['Flagellum', 660, 130, 652, 196]]);
    },
    neuron: function (x, f, h, time) {
      [[80, 60], [40, 150], [50, 260], [110, 330], [210, 50], [230, 320]].forEach(function (d) { line(x, [150, 190, (150 + d[0]) / 2 + 8, (190 + d[1]) / 2 - 8, d[0], d[1]], '#e0a24a', 11); line(x, [(150 + d[0]) / 2 + 8, (190 + d[1]) / 2 - 8, d[0] + 34, d[1] - 16], '#e0a24a', 6); });
      line(x, [150, 190, 720, 190], '#e0a24a', 12); [[800, 110], [820, 180], [800, 260]].forEach(function (d) { line(x, [720, 190, d[0], d[1]], '#e0a24a', 8); oval(x, d[0], d[1], 11, 11, '#e0a24a'); }); oval(x, 150, 190, 62, 56, '#f8d79b', '#e0a24a', 5); oval(x, 150, 190, 22, 22, '#c9b6ec', '#7B4FD6', 4); for (var i = 0; i < 5; i++) rect(x, 240 + i * 94, 170, 80, 40, 20, '#cfe4f7', '#5b9bd0', 4);
      if (f.r) { var k = (time * 0.7) % 1, a = 210 + 520 * k, g = x.createRadialGradient(a, 190, 2, a, 190, 38); g.addColorStop(0, 'rgba(255,214,60,1)'); g.addColorStop(1, 'rgba(255,214,60,0)'); oval(x, a, 190, 38, 38, g); arrow(x, 400, 130, 520, 130, SOFT, 4); }
      names(x, f, h, [['Dendrites', 250, 370, 214, 300], ['Nucleus', 250, 90, 160, 180], ['Axon', 420, 290, 420, 192], ['Myelin sheath', 560, 290, 560, 204], ['Nerve ending', 660, 60, 796, 108]]);
    },
    dna: function (x, f, h, time) {
      var s = f.r ? time * 1.4 : 0, P = [['A', 'T'], ['C', 'G'], ['T', 'A'], ['G', 'C'], ['G', 'C'], ['A', 'T']], C = { A: '#E74C3C', T: '#F0A92E', C: '#2F6FDE', G: '#1d8b57' }, i, k, L = [[], []];
      for (i = 0; i < 18; i++) { var y = 24 + i * 29, t = y / 260 * T + s, a = 170 + 100 * Math.sin(t), b = 170 - 100 * Math.sin(t), p = P[i % 6]; line(x, [a, y, 170, y], C[p[0]], 9); line(x, [170, y, b, y], C[p[1]], 9); if (f.l && Math.abs(Math.sin(t)) > 0.75) { h.label(x, p[0], (a + 170) / 2, y, 17, DARK); h.label(x, p[1], (b + 170) / 2, y, 17, DARK); } }
      for (i = 0; i <= 540; i += 6) for (k = 0; k < 2; k++) L[k].push(170 + (k ? -100 : 100) * Math.sin((i + 8) / 260 * T + s), i + 8); line(x, L[0], '#36716b', 11); line(x, L[1], '#7ab8b0', 11);
    }
  };
  function mito(x, a, b, t) { x.save(); x.translate(a, b); x.rotate(t); oval(x, 0, 0, 40, 21, '#f7b98f', '#c0622d', 4); line(x, [-27, 0, -18, -10, -9, 9, 0, -10, 9, 9, 18, -10, 27, 0], '#c0622d', 3); x.restore(); }
  function dots(x, l) { l.forEach(function (p) { oval(x, p[0], p[1], 5, 5, '#2b9b8f'); }); }
  /* A whole circuit: battery on the left, meter on top, lamps with their volts and amps. */
  function board(x, f, h, time, row) {
    var c = circuit(f.o, row), n = c.R.length, on = f.r, hot = Math.max.apply(null, c.each.map(function (e) { return e.i * e.v; })), t = 70, b = 390, l = 90, r = 690, X;
    function glow(e) { return on ? 0.15 + 0.85 * e.i * e.v / hot : 0; }
    line(x, [l, 205, l, t, 170, t]); line(x, [226, t, r, t]); line(x, [l, 255, l, b, r, b]);
    if (row) line(x, [r, t, r, b]);
    (f.v ? [[205, 17, 8], [221, 34, 4], [239, 17, 8], [255, 34, 4]] : [[205, 34, 4], [221, 17, 8], [239, 34, 4], [255, 17, 8]]).forEach(function (p) { line(x, [l - p[1], p[0], l + p[1], p[0]], DARK, p[2]); }); h.label(x, fmt(c.V) + ' V', l - 44, 280, 24, DARK); h.label(x, f.v ? '\u2212' : '+', l - 26, 184, 26, f.v ? BLUE : RED); h.label(x, f.v ? '+' : '\u2212', l + 28, 278, 26, f.v ? RED : BLUE); if (row) key(x, f, h, 390, 230);
    var at = c.R.map(function (_, i) { return row ? 90 + 600 * (i + 0.5) / n : n === 1 ? r : 310 + 380 * i / (n - 1); });
    if (!row) at.forEach(function (X) { line(x, [X, t, X, b]); if (n > 1) { oval(x, X, t, 6, 6, DARK); oval(x, X, b, 6, 6, DARK); } });
    if (row) current(x, f, [l, 205, l, t, r, t, r, b, l, b, l, 255], 70, time, 210);
    if (!row) {
      key(x, f, h, 390, 446); current(x, f, [l, 205, l, t, at[0], t], 100, time); current(x, f, [at[0], b, l, b, l, 255], 100, time); var left = c.I;
      c.each.forEach(function (e, i) { current(x, f, [at[i], t, at[i], 190], 100 * e.i / c.I, time); current(x, f, [at[i], 270, at[i], b], 100 * e.i / c.I, time); left -= e.i; if (i < n - 1) { current(x, f, [at[i], t, at[i + 1], t], 100 * left / c.I, time); current(x, f, [at[i + 1], b, at[i], b], 100 * left / c.I, time); } });
    }
    meter(x, h, 198, t, 'A'); h.label(x, fmt(c.I) + ' A', 198, t - 46, 22, BLUE);
    c.each.forEach(function (e, i) {
      X = at[i]; if (row) { lamp(x, X, b, 34, glow(e)); h.label(x, fmt(c.R[i]) + ' \u03a9', X, b + 54, 22, DARK); h.label(x, fmt(e.v) + ' V', X, b - 58, 22, RED); return; }
      var s = X > 640 ? -1 : 1; lamp(x, X, 230, 34, glow(e)); h.label(x, fmt(c.R[i]) + ' \u03a9', X + 44 * s, 206, 21, DARK, s > 0 ? 'left' : 'right'); h.label(x, fmt(e.i) + ' A', X + 44 * s, 256, 21, BLUE, s > 0 ? 'left' : 'right');
    });
  }
  function draw(x, f, h, time) {
    var i = info(f); x.translate(f.x, f.y); x.scale(f.z, f.z);
    if (f.q) { var s = f.q % 2 ? [i.h, i.w] : [i.w, i.h]; x.translate(s[0] / 2, s[1] / 2); x.rotate(f.q * T / 4); x.translate(-i.w / 2, -i.h / 2); }
    x.translate(i.dx || 0, i.dy || 0); DRAW[f.id](x, f, h, f.r ? time : 0);
  }
  function name(f) { var it = info(f); if (it.title) return it.title(f); if (f.id === 'atom') return element(f.o).name; if (f.id === 'molecule') return MOL[f.o][0]; return info(f).name; }
  /* ---------- which way the current goes ----------
     path runs from + round to \u2212. Arrows sit on the wire even when it is off; dots move when it is on.
     f.v swaps the battery round, f.n shows the electrons, which move the other way. */
  function turnBack(p) { var o = []; for (var i = p.length - 2; i >= 0; i -= 2) o.push(p[i], p[i + 1]); return o; }
  function chevrons(x, p, colour, every) {
    for (var i = 2; i < p.length; i += 2) {
      var dx = p[i] - p[i - 2], dy = p[i + 1] - p[i - 1], l = Math.hypot(dx, dy); if (l < 40) continue;
      var n = Math.max(1, Math.round(l / (every || 190))), ux = dx / l, uy = dy / l;
      for (var k = 1; k <= n; k++) { var a = p[i - 2] + dx * (k - 0.5) / n, b = p[i - 1] + dy * (k - 0.5) / n; x.beginPath(); x.moveTo(a + ux * 15, b + uy * 15); x.lineTo(a - ux * 9 - uy * 11, b - uy * 9 + ux * 11); x.lineTo(a - ux * 3, b - uy * 3); x.lineTo(a - ux * 9 + uy * 11, b - uy * 9 - ux * 11); x.closePath(); shape(x, colour, '#fff', 2); }
    }
  }
  function current(x, f, path, speed, time, every) {
    var p = f.v ? turnBack(path) : path, col = f.n ? BLUE : RED; if (f.n) p = turnBack(p);
    if (f.r) flow(x, p, speed, time, f.n ? '#5b9bff' : '#F0A92E'); chevrons(x, p, col, every);
  }
  function key(x, f, h, a, b) { h.label(x, f.n ? 'Electrons flow from \u2212 to +' : 'Current flows from + to \u2212', a, b, 20, f.n ? BLUE : RED); }
  function shade(x, a, b, r, colour, w) { var g = x.createRadialGradient(a - r * 0.35, b - r * 0.4, r * 0.08, a, b, r); g.addColorStop(0, '#fff'); g.addColorStop(0.32, colour); g.addColorStop(1, dim(colour, 0.72)); oval(x, a, b, r, r, g, w === 0 ? null : dim(colour, 0.5), w || 1.5); }
  function dim(c, k) { var n = parseInt(c.slice(1), 16); return 'rgb(' + [n >> 16, n >> 8 & 255, n & 255].map(function (v) { return Math.round(v * k); }).join(',') + ')'; }
  /* An outline from a short path text: "M x y L x y Q x y x y C ... Z" */
  function trace(x, d, fill, edge, w) { x.beginPath(); (d.match(/[MLQCZ][^MLQCZ]*/g) || []).forEach(function (s) { var n = (s.slice(1).match(/-?\d+(\.\d+)?/g) || []).map(Number), by = { M: 2, L: 2, Q: 4, C: 6 }[s[0]], go = { M: 'moveTo', L: 'lineTo', Q: 'quadraticCurveTo', C: 'bezierCurveTo' }[s[0]]; if (s[0] === 'Z') return x.closePath(); for (var i = 0; i < n.length; i += by) x[i && s[0] === 'M' ? 'lineTo' : go].apply(x, n.slice(i, i + by)); }); shape(x, fill, edge, w); }
  /* A place along a line of points, from 0 to 1. */
  function along(p, k) { var len = [], tot = 0, i; for (i = 2; i < p.length; i += 2) { var l = Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]); len.push(l); tot += l; } var d = Math.max(0, Math.min(1, k)) * tot; for (i = 0; i < len.length - 1 && d > len[i]; i++) d -= len[i]; var q = len[i] ? d / len[i] : 0; return [p[2 * i] + (p[2 * i + 2] - p[2 * i]) * q, p[2 * i + 1] + (p[2 * i + 3] - p[2 * i + 1]) * q]; }
  function down(x, y0, y1, a, b) { var g = x.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, a); g.addColorStop(1, b); return g; }
  var kit = { DARK: DARK, SOFT: SOFT, BLUE: BLUE, RED: RED, T: T, fmt: fmt, eqs: eqs, line: line, shape: shape, rect: rect, oval: oval, arrow: arrow, names: names, flow: flow, lamp: lamp, meter: meter, bubbles: bubbles, flame: flame, water: water, spinning: spinning, mito: mito, dots: dots, item: item, numbers: numbers, element: element, low: low, MASS: MASS, neutrons: neutrons, massLines: massLines,
    turnBack: turnBack, chevrons: chevrons, current: current, key: key, shade: shade, dim: dim, trace: trace, along: along, down: down, words: words, PAINT: PAINT };
  return { add: add, widen: widen, kit: kit, sides: sides, LIST: LIST, MOL: MOL, EL: EL, info: info, make: make, size: size, set: set, command: command, facts: facts, valid: valid, name: name, draw: draw, balance: balance, formula: formula, circuit: circuit, lens: lens, shells: shells, isReaction: isReaction };
})();
if (typeof module !== 'undefined') module.exports = IBoardScience;
