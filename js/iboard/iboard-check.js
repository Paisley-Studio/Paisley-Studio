/* Paisley iBoard: checks what a student drew. No page and no database, so node can test it
   (functions/test/iboard-check.test.js).

     IBoardCheck.wire(ink)              the circuit on a page: its parts, what joins them, the current in each
     IBoardCheck.circuit(ink, need)     -> [{ ok, text }]  need: { parts: { Lamp: 2 }, layout: '' | 'series' | 'parallel' }
     IBoardCheck.shape(ink, need)       -> [{ ok, text }]  need: { kind: 'Cone', size: '3 x 4 cm' }
     IBoardCheck.words(given, right)    -> 'right' | 'near' | 'wrong' | 'empty'
     IBoardCheck.mark(task, pages, say, key) -> every question marked, with a score
     IBoardCheck.symbol(ring, inside)   a hand-drawn circuit symbol -> [names, the likeliest first], sure when there is one
     IBoardCheck.cell(a, b)             two hand-drawn lines that make a cell, or null

   A circuit is not matched against a picture: it is worked out. Pen lines, tidy lines and shapes are wires, the
   circuit symbols are the parts, and the current is solved, so any correct way of drawing it is right. */
var IBoardCheck = (function () {
  'use strict';
  var M = typeof IBoardMaths !== 'undefined' ? IBoardMaths : require('./iboard-maths.js'), S = typeof IBoardScience !== 'undefined' ? IBoardScience : require('./iboard-science.js');
  var NEAR = 30; /* how far apart two ends may be and still be joined, on a 1600 x 900 page */
  /* half the width of each symbol's body, in its own units; its wires run from there to 90 */
  var BODY = { 'Cell': 9, 'Battery': 34, 'Lamp': 28, 'Ammeter': 28, 'Voltmeter': 28, 'Motor': 28, 'Switch (open)': 36, 'Switch (closed)': 36, 'Resistor': 40, 'Variable resistor': 40, 'Thermistor': 40, 'LDR': 40, 'Fuse': 40, 'Diode': 20, 'LED': 20 };
  var OHMS = { 'Ammeter': 1e-3, 'Fuse': 1e-3, 'Switch (closed)': 1e-3, 'Switch (open)': 1e9, 'Voltmeter': 1e7 };
  var LOADS = /^(Lamp|Resistor|Variable resistor|Thermistor|LDR|Motor|LED|Diode)$/, ONEWAY = /^(LED|Diode)$/;
  function low(t) { return /^(LED|LDR)$/.test(t) ? t : t.toLowerCase(); }
  function many(n, t) { return n === 1 ? 'one ' + low(t) : n + ' ' + (/y$/.test(t) ? low(t).slice(0, -1) + 'ies' : /ch$/.test(t) ? low(t) + 'es' : low(t) + 's'); }
  function a(t) { return (/^(A|LE|LD)/.test(t) ? 'an ' : 'a ') + low(t); }
  function plain(o) { return o.replace(/ \((open|closed)\)$/, ''); }

  /* Where a circuit symbol sits: its middle, which way its wire runs, and how long its body and its wires are. */
  function place(f) {
    var s = S.size(f), q = f.q || 0, u = [[1, 0], [0, 1], [-1, 0], [0, -1]][q], v = [-u[1], u[0]];
    return { o: f.o, f: f, u: u, v: v, c: [f.x + s[0] / 2 - 10 * f.z * v[0], f.y + s[1] / 2 - 10 * f.z * v[1]], end: 90 * f.z, body: (BODY[f.o] || 40) * f.z };
  }
  function on(p, x, y) { var dx = x - p.c[0], dy = y - p.c[1]; return [dx * p.u[0] + dy * p.u[1], dx * p.v[0] + dy * p.v[1]]; }

  /* A point every few units along a line of points. */
  function dense(p) {
    var out = [[p[0], p[1]]];
    for (var i = 2; i < p.length; i += 2) { var n = Math.max(1, Math.ceil(Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]) / 8)); for (var k = 1; k <= n; k++) out.push([p[i - 2] + (p[i] - p[i - 2]) * k / n, p[i - 1] + (p[i + 1] - p[i - 1]) * k / n]); }
    return out;
  }
  function wires(ink) {
    var out = [];
    ink.forEach(function (s) {
      if (s.k === 'line') out.push(dense(s.p));
      else if (s.k === 'poly') out.push(dense(s.p.concat(s.p.slice(0, 2))));
      else if (s.k === 'ellipse') { var p = []; for (var i = 0; i <= 48; i++) p.push(s.x + s.rx * Math.cos(i * Math.PI / 24), s.y + s.ry * Math.sin(i * Math.PI / 24)); out.push(dense(p)); }
      else if (!s.k && !s.h && s.p.length >= 4) { var d = dense(s.p); if (d.length > 4) out.push(d); }
    });
    return out;
  }

  function wire(ink) {
    var parts = ink.filter(function (f) { return f.k === 'sci' && f.id === 'sym'; }).slice(0, 40).map(place), runs = [];
    /* A symbol dropped on a wire cuts it, so a big rectangle with parts on it is a circuit too. */
    wires(ink).forEach(function (w) {
      var run = null; w.forEach(function (q, i) {
        if (parts.some(function (p) { var t = on(p, q[0], q[1]); return Math.abs(t[0]) < p.body && Math.abs(t[1]) < Math.max(NEAR, 0.6 * p.body); })) { run = null; return; }
        if (!run) runs.push(run = { p: [], ends: [] }); run.p.push(q); if (i === 0 || i === w.length - 1) run.ends.push(q);
      });
    });
    var N = runs.length + 2 * parts.length, up = Array.from({ length: N }, function (_, i) { return i; });
    function top(i) { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }
    function join(i, j) { up[top(i)] = top(j); }
    function leg(k, side) { return runs.length + 2 * k + side; }
    /* side 0 is the left leg of the symbol before it is turned, which is the + end of a cell */
    function touches(p, side, q, slack) { var t = on(p, q[0], q[1]), d = side ? t[0] : -t[0]; return d >= p.body * 0.98 && d <= p.end + slack && Math.abs(t[1]) <= NEAR; }
    runs.forEach(function (r, i) {
      parts.forEach(function (p, k) { [0, 1].forEach(function (s) { if (r.p.some(function (q) { return touches(p, s, q, NEAR); })) join(i, leg(k, s)); }); });
      runs.forEach(function (o, j) { if (i !== j && top(i) !== top(j) && r.ends.some(function (e) { return o.p.some(function (q) { return Math.abs(q[0] - e[0]) <= NEAR && Math.hypot(q[0] - e[0], q[1] - e[1]) <= NEAR; }); })) join(i, j); });
    });
    parts.forEach(function (p, k) { parts.forEach(function (o, j) { if (k !== j) [0, 1].forEach(function (s) { var way = s ? 1 : -1, e = [p.c[0] + way * p.end * p.u[0], p.c[1] + way * p.end * p.u[1]]; [0, 1].forEach(function (z) { if (touches(o, z, e, NEAR)) join(leg(k, s), leg(j, z)); }); }); }); });
    var count = {}; parts.forEach(function (p, k) { p.a = top(leg(k, 0)); p.b = top(leg(k, 1)); count[p.a] = (count[p.a] || 0) + 1; count[p.b] = (count[p.b] || 0) + 1; });
    parts.forEach(function (p) { p.loose = (count[p.a] < 2 ? 1 : 0) + (count[p.b] < 2 ? 1 : 0); });
    return parts;
  }

  /* The current in every part. o.closed: treat open switches as closed; o.without: a part taken out; o.as: { part: ohms } */
  function solve(parts, o) {
    o = o || {}; var id = {}, n = 0, use = parts.filter(function (p) { return p !== o.without; }), off = [], I = [];
    use.forEach(function (p) { [p.a, p.b].forEach(function (t) { if (id[t] === undefined) id[t] = n++; }); });
    for (var pass = 0; pass < 6; pass++) {
      var A = Array.from({ length: n }, function () { return new Array(n + 1).fill(0); });
      for (var i = 0; i < n; i++) A[i][i] = 1e-10;
      var G = use.map(function (p) {
        var volts = p.o === 'Cell' ? 1.5 : p.o === 'Battery' ? 3 : 0, r = volts ? 0.01 : o.closed && p.o === 'Switch (open)' ? 1e-3 : o.as && o.as.has(p) ? o.as.get(p) : off.indexOf(p) !== -1 ? 1e9 : OHMS[p.o] || 10, g = 1 / r, x = id[p.a], y = id[p.b];
        A[x][x] += g; A[y][y] += g; A[x][y] -= g; A[y][x] -= g; if (volts) { A[x][n] += volts * g; A[y][n] -= volts * g; } return { g: g, v: volts };
      });
      for (var c = 0; c < n; c++) { var m = c; for (i = c + 1; i < n; i++) if (Math.abs(A[i][c]) > Math.abs(A[m][c])) m = i; var t = A[c]; A[c] = A[m]; A[m] = t; for (i = 0; i < n; i++) if (i !== c && A[i][c]) { var k = A[i][c] / A[c][c]; for (var j = c; j <= n; j++) A[i][j] -= k * A[c][j]; } }
      var V = A.map(function (r, i) { return r[n] / r[i]; });
      /* from leg a to leg b through the part; a cell pushes it the other way, out of its + leg */
      I = use.map(function (p, i) { return p.a === p.b && !G[i].v ? 0 : (V[id[p.a]] - V[id[p.b]] - G[i].v) * G[i].g; });
      var back = use.filter(function (p, i) { return ONEWAY.test(p.o) && off.indexOf(p) === -1 && I[i] < -1e-6; }); if (!back.length) break; off = off.concat(back);
    }
    var out = new Map(); use.forEach(function (p, i) { out.set(p, I[i]); });
    out.short = use.some(function (p, i) { return G[i].v && Math.abs(I[i]) > 20; }); out.volts = function (p) { return Math.abs(V[id[p.a]] - V[id[p.b]]); }; return out;
  }
  function flows(I, p) { return Math.abs(I.get(p) || 0) > 1e-3; }
  /* The lamps that are on right now, open switches and all. */
  function lit(ink) { var P = wire(ink); if (!P.some(function (p) { return p.o === 'Lamp'; }) || !P.some(function (p) { return /^(Cell|Battery)$/.test(p.o); })) return []; var I = solve(P); return I.short ? [] : P.filter(function (p) { return p.o === 'Lamp' && flows(I, p); }).map(function (p) { return p.f; }); }

  function circuit(ink, need) {
    var P = wire(ink), out = [], want = need.parts || {}; function say(ok, yes, no) { out.push({ ok: !!ok, text: ok ? yes : no }); return !!ok; }
    function got(t) { return P.filter(function (p) { return plain(p.o) === t; }); }
    Object.keys(want).forEach(function (t) {
      var n = got(t).length, k = want[t], enough = n >= k || (t === 'Battery' && k === 1 && got('Cell').length > 1) || (t === 'Cell' && k > 1 && got('Battery').length > 0);
      say(enough, k === 1 ? 'There is ' + a(t) : 'There are ' + many(k, t), n ? 'It needs ' + many(k, t) + '. There ' + (n === 1 ? 'is' : 'are') + ' ' + n : 'It needs ' + (k === 1 ? a(t) : many(k, t)));
    });
    if (!P.length) { out.push({ ok: false, text: 'Join the parts up with wires' }); return out; }
    var loose = P.filter(function (p) { return p.loose; }), first = loose[0];
    say(!first, 'Every part is joined at both ends', first && 'The ' + low(plain(first.o)) + ' is not joined at ' + (first.loose === 2 ? 'either end' : 'one end') + (loose.length > 1 ? ', and ' + (loose.length - 1) + ' more to join' : ''));
    var power = P.some(function (p) { return /^(Cell|Battery)$/.test(p.o); }), I = solve(P, { closed: true }), load = P.filter(function (p) { return LOADS.test(p.o); }), amps = got('Ammeter'), volts = got('Voltmeter');
    if (I.short) {
      var by = amps.filter(function (p) { return !solve(P, { closed: true, without: p }).short; })[0];
      out.push({ ok: false, text: by ? 'The ammeter lets the current skip a part. Put it in the loop, not across a part' : 'Short circuit: there is a way round with no lamp or resistor in it' });
      if (need.layout) out.push({ ok: false, text: 'Not ' + (need.layout === 'series' ? 'in series' : 'in parallel') + ' yet' }); return out;
    }
    var dead = load.filter(function (p) { return !flows(I, p); }), all = load.length && !dead.length, stuck = !all && volts.filter(function (p) { var J = solve(P, { closed: true, as: new Map([[p, 1e-3]]) }); return !J.short && load.filter(function (q) { return flows(J, q); }).length > load.length - dead.length; })[0];
    var gate = P.some(function (p) { return p.o === 'Switch (open)'; }), oneway = dead.filter(function (p) { return ONEWAY.test(p.o) && !p.loose; })[0];
    say(all, gate ? 'The loop is complete: close the switch and the current flows' : 'The loop is complete and the current flows', !power ? 'It needs a cell or a battery to push the current' : !load.length ? 'There is nothing for the current to run' : stuck ? 'The voltmeter blocks the current. Join it across a part, not in the loop' : oneway ? 'The ' + low(oneway.o) + ' faces the wrong way, so no current passes' : !dead.length ? '' : dead.length < load.length ? 'No current reaches ' + many(dead.length, plain(dead[0].o)).replace(/^one /, 'the ') : 'The loop is broken, or the cells push against each other');
    if (need.layout) {
      var runs = load.filter(function (p) { return !ONEWAY.test(p.o); }), rest = runs.map(function (p) { var J = solve(P, { closed: true, without: p }); return runs.filter(function (q) { return q !== p && flows(J, q); }).length; }), two = all && runs.length > 1;
      if (need.layout === 'series') say(two && rest.every(function (n) { return n === 0; }), 'In series: one loop, so if one goes out they all do', runs.length < 2 ? 'Series needs two parts or more in one loop' : 'Not in series yet: there must be only one loop');
      else say(two && rest.every(function (n) { return n === runs.length - 1; }), 'In parallel: each has its own loop, so one can go out alone', runs.length < 2 ? 'Parallel needs two branches or more' : 'Not in parallel yet: each one needs its own loop to the cell');
    }
    if (want.Ammeter && amps.length) say(amps.every(function (p) { return flows(I, p); }), 'The ammeter is in the loop, so it measures the current', 'The ammeter is not in the loop, so it reads zero');
    if (want.Voltmeter && volts.length) say(!stuck && volts.every(function (p) { return I.volts(p) > 0.05 && load.some(function (q) { return (q.a === p.a && q.b === p.b) || (q.a === p.b && q.b === p.a); }); }), 'The voltmeter is across a part, so it measures the voltage', stuck ? 'The voltmeter must go across a part' : 'Join the voltmeter to both sides of a lamp or resistor');
    return out;
  }

  /* ---------- shapes ---------- */
  var SHAPES = ['Cone', 'Cylinder', 'Sphere', 'Frustum', 'Cube', 'Cuboid', 'Triangle', 'Rectangle', 'Square', 'Circle', 'Pentagon', 'Hexagon'];
  function kindOf(f) { if (f.k === 'box') { var d = f.d, e = 0.06 * Math.max.apply(null, d); return Math.abs(d[0] - d[1]) < e && Math.abs(d[1] - d[2]) < e ? 'Cube' : 'Cuboid'; } if (f.k === 'ellipse') return Math.min(f.rx, f.ry) > 0.85 * Math.max(f.rx, f.ry) ? 'Circle' : 'Oval'; return /^(poly|solid)$/.test(f.k) ? M.name(f) : ''; }
  function sized(f) { return f.k === 'box' ? (f.n ? f.d : null) : f.n === 0 ? null : f.s || null; }
  /* The figure an instruction describes, or an error in words. */
  function model(need) { var k = need.kind; if (!need.size) return null; return M.command((k === 'Cuboid' ? 'cuboid' : k.toLowerCase()) + ' ' + need.size, { c: '#000', w: 3, x: 0, y: 0 }); }
  function shape(ink, need) {
    var figs = ink.filter(function (f) { return /^(box|poly|ellipse|solid)$/.test(f.k || ''); }), raw = ink.filter(function (s) { return !s.k && !s.h; }).slice(-40);
    if (raw.length) M.sort(raw.map(function (s) { return s.p; }), function () { return true; }, { c: '#000', w: 3 }).forEach(function (g) { figs.push(g.f); });
    var mine = figs.filter(function (f) { var k = kindOf(f); return k === need.kind || (need.kind === 'Cuboid' && k === 'Cube') || (need.kind === 'Rectangle' && k === 'Square') || (need.kind === 'Pentagon' && f.g === 'ngon' && f.p.length === 10) || (need.kind === 'Hexagon' && f.g === 'ngon' && f.p.length === 12); }), n = need.kind.toLowerCase();
    var other = !mine.length && figs[0] && kindOf(figs[figs.length - 1]).toLowerCase(), out = [{ ok: !!mine.length, text: mine.length ? 'There is a ' + n : other ? 'That looks like ' + (/^[aeiou]/.test(other) ? 'an ' : 'a ') + other + '. Draw a ' + n : 'Draw a ' + n }];
    if (need.size) {
      var m = model(need), w = sized(m), have = mine.map(function (f) { return { f: f, s: sized(f) }; }).filter(function (k) { return k.s; }), flat = /^(Cuboid|Cube|Rectangle|Square|Triangle)$/.test(need.kind);
      function same(s) { var p = s.slice(), q = w.slice(); if (flat) { p.sort(up); q.sort(up); } if (need.kind === 'Frustum') { p = [Math.max(p[0], p[1]), Math.min(p[0], p[1]), p[2]]; q = [Math.max(q[0], q[1]), Math.min(q[0], q[1]), q[2]]; } return p.length === q.length && p.every(function (v, i) { return Math.abs(v - q[i]) <= 0.01 * q[i]; }); }
      var hit = have.filter(function (k) { return same(k.s); }), units = hit.some(function (k) { return !m.u || k.f.u === m.u; });
      out.push({ ok: !!hit.length && units, text: hit.length ? (units ? 'Its sizes are right' : 'The numbers are right. Write the units too, in ' + m.u) : have.length ? 'Its sizes are not right yet' : 'Press the shape and type its sizes' });
    }
    return out;
  }
  function up(x, y) { return x - y; }

  /* ---------- typed answers ---------- */
  function tidy(t) { return String(t || '').toLowerCase().replace(/\u2212/g, '-').replace(/\u00b2/g, '2').replace(/\u00b3/g, '3').replace(/\([^)]*\)/g, ' ').replace(/[^a-z0-9.\/%-]+/g, ' ').replace(/\b(the|an|a)\b/g, ' ').replace(/\s+/g, ' ').trim(); }
  function one(w) { return w.split(' ').map(function (p) { return p.length > 3 ? p.replace(/ies$/, 'y').replace(/([^s])s$/, '$1') : p; }).join(''); }
  function apart(s, t) { var d = Array.from({ length: t.length + 1 }, function (_, i) { return i; }); for (var i = 1; i <= s.length; i++) { var last = d[0]; d[0] = i; for (var j = 1; j <= t.length; j++) { var was = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, last + (s[i - 1] === t[j - 1] ? 0 : 1)); last = was; } } return d[t.length]; }
  function number(t) { var m = String(t || '').replace(/\u2212/g, '-').replace(/(\d)[, ](?=\d{3}\b)/g, '$1').match(/-?\d*\.?\d+(?:\s*\/\s*\d*\.?\d+)?/); if (!m) return null; var p = m[0].split('/').map(Number), v = p.length > 1 ? p[0] / p[1] : p[0]; return isFinite(v) ? { v: v, unit: one(tidy(String(t).replace(/\u2212/g, '-').replace(/(\d)[, ](?=\d{3}\b)/g, '$1').slice(m.index + m[0].length))), whole: !/[./]/.test(m[0]), before: String(t).slice(0, m.index) } : null; }
  /* Two names for one thing: whichever the desk wrote, the other is right too. */
  var ALSO = ['lamp|bulb|light bulb|electric lamp|electric bulb', 'dry cell|cell', 'wire|connecting wire|copper wire', 'variable resistor|rheostat', 'mitochondrion|mitochondria', 'cell membrane|membrane|plasma membrane', 'vacuole|large vacuole|central vacuole|permanent vacuole', 'trachea|windpipe', 'oesophagus|esophagus|gullet', 'alveoli|alveolus|air sac', 'stoma|stomata', 'bacterium|bacteria', 'nucleus|nuclei', 'light dependent resistor|ldr', 'light emitting diode|led', 'bunsen burner|bunsen', 'measuring cylinder|graduated cylinder'].map(function (g) { return g.split('|').map(one); });
  function also(w) { return ALSO.filter(function (g) { return g.indexOf(w) !== -1; })[0] || [w]; }
  function match(g, w) { return g === w ? 'right' : apart(g, w) <= (w.length > 8 ? 2 : w.length > 4 ? 1 : 0) ? 'near' : 'wrong'; }
  function words(given, right) {
    if (!String(given || '').trim()) return 'empty'; var best = 'wrong';
    String(right || '').split(/\s+or\s+|\|/i).filter(function (r) { return r.trim(); }).forEach(function (r) {
      var R = number(r), G = number(given), v = 'wrong';
      if (R && !/[a-z]/i.test(R.before.replace(/^.*=/, ''))) { /* a number: 1% either way for rounding, and the units if any were asked for */
        if (G) { var ok = Math.abs(G.v - R.v) <= (R.whole && Math.abs(R.v) < 100 ? 1e-9 : 0.01 * Math.abs(R.v) + 1e-9); v = !ok ? 'wrong' : !R.unit || G.unit === R.unit ? 'right' : 'near'; }
      } else { var g = one(tidy(given)), w = one(tidy(r)) || r.trim(); if (!g) { g = String(given).trim(); w = r.trim(); } v = also(w).map(function (k) { return match(g, k); }).sort(function (a, b) { return 'right near wrong'.indexOf(a) - 'right near wrong'.indexOf(b); })[0]; }
      if (v === 'right' || (v === 'near' && best === 'wrong')) best = v;
    });
    return best;
  }

  /* ---------- the whole task ----------
     task: { pages: [{ ink, asks: [{ id, t, marks, ... }] }] }; pages: the student's ink for each page; say: { id: text }; key: { id: answer }.
     state: right | near | part | wrong | empty | yours (for the tutor) | hidden (no key, so it cannot be told) */
  function mark(task, pages, say, key) {
    var out = { asks: [], got: 0, of: 0, auto: 0, yours: 0 };
    task.pages.forEach(function (p, i) {
      var ink = (p.ink || []).concat((pages[i] || {}).ink || []);
      (p.asks || []).forEach(function (q) {
        var m = q.marks == null ? 1 : q.marks, r = { id: q.id, t: q.t, page: i, marks: m, got: 0, list: [], state: 'empty' }, text = (say || {})[q.id] || '';
        if (q.t === 'label' || q.t === 'answer') { r.said = text; r.state = !text.trim() ? 'empty' : key ? words(text, key[q.id]) : 'hidden'; if (key) r.right = key[q.id]; r.got = r.state === 'right' || r.state === 'near' ? m : 0; }
        else if (q.t === 'circuit' || q.t === 'shape') {
          r.list = q.t === 'circuit' ? circuit(ink, q) : shape(((pages[i] || {}).ink) || [], q); var ok = r.list.filter(function (l) { return l.ok; }).length;
          r.state = ok === r.list.length ? 'right' : ok ? 'part' : 'empty'; r.got = ok === r.list.length ? m : Math.floor(m * ok / r.list.length * 2) / 2; if (r.got >= m && ok < r.list.length) r.got = Math.max(0, m - 0.5);
        } else { r.said = text; r.state = 'yours'; out.yours += m; }
        out.of += m; if (r.state !== 'yours') out.auto += m; out.got += r.got; out.asks.push(r);
      });
    });
    return out;
  }

  /* ---------- reading a hand-drawn circuit symbol ---------- */
  function box(p) { return M.bounds({ p: p }); }
  function straight(p) { var n = p.length, l = Math.hypot(p[n - 2] - p[0], p[n - 1] - p[1]), far = 0; if (l < 12) return null; for (var i = 0; i < n; i += 2) far = Math.max(far, Math.abs((p[n - 2] - p[0]) * (p[1] - p[i + 1]) - (p[0] - p[i]) * (p[n - 1] - p[1])) / l); return far < 0.14 * l ? { l: l, a: [p[0], p[1]], b: [p[n - 2], p[n - 1]], t: Math.atan2(p[n - 1] - p[1], p[n - 2] - p[0]) } : null; }
  function between(s, t) { var d = Math.abs(s - t) % Math.PI; return Math.min(d, Math.PI - d); }
  /* ring: a circle's strokes box; inside: the strokes drawn in it. */
  function symbol(ring, inside) {
    var w = ring[2] - ring[0], L = inside.map(straight);
    if (!inside.length) return { list: ['Lamp', 'Ammeter', 'Voltmeter', 'Motor'] };
    if (inside.length === 2 && L[0] && L[1] && between(L[0].t, L[1].t) > 0.7 && Math.min(L[0].l, L[1].l) > 0.55 * w) { var m = function (l) { return [(l.a[0] + l.b[0]) / 2, (l.a[1] + l.b[1]) / 2]; }, d = Math.hypot(m(L[0])[0] - m(L[1])[0], m(L[0])[1] - m(L[1])[1]); if (d < 0.22 * w) return { sure: 'Lamp' }; }
    /* a letter: V is narrow at the bottom, A at the top, M is wide at both */
    var P = [], b = box([].concat.apply([], inside)), h = b[3] - b[1], bw = b[2] - b[0]; inside.forEach(function (p) { dense(p).forEach(function (q) { P.push(q); }); });
    function wide(from, to) { var X = P.filter(function (q) { var k = (q[1] - b[1]) / h; return k >= from && k <= to; }).map(function (q) { return q[0]; }); return X.length ? (Math.max.apply(null, X) - Math.min.apply(null, X)) / bw : 0; }
    if (h > 0.2 * w && bw > 0.15 * w && inside.length < 5) { var tp = wide(0, 0.16), lo = wide(0.84, 1); if (tp > 0.62 && lo < 0.45) return { sure: 'Voltmeter' }; if (lo > 0.62 && tp < 0.45) return { sure: 'Ammeter' }; if (tp > 0.5 && lo > 0.62) return { list: ['Motor', 'Ammeter', 'Voltmeter', 'Lamp'] }; }
    return { list: ['Lamp', 'Ammeter', 'Voltmeter', 'Motor'] };
  }
  /* Two lines side by side, one clearly longer: a cell. -> { x, y, q, z } */
  function cell(p, r) {
    var s = straight(p), t = straight(r); if (!s || !t || between(s.t, t.t) > 0.3) return null;
    var big = s.l >= t.l ? s : t, small = big === s ? t : s, gap = [(small.a[0] + small.b[0] - big.a[0] - big.b[0]) / 2, (small.a[1] + small.b[1] - big.a[1] - big.b[1]) / 2], g = Math.hypot(gap[0], gap[1]);
    if (big.l < 1.35 * small.l || big.l > 4 * small.l || big.l > 200 || big.l < 34 || g < 7 || g > 0.9 * big.l || between(Math.atan2(gap[1], gap[0]), big.t) < 1.15) return null;
    return { x: big.a[0] / 2 + big.b[0] / 2 + gap[0] / 2, y: big.a[1] / 2 + big.b[1] / 2 + gap[1] / 2, q: Math.abs(gap[0]) > Math.abs(gap[1]) ? (gap[0] > 0 ? 0 : 2) : (gap[1] > 0 ? 1 : 3), z: Math.max(0.8, Math.min(2, big.l / 64)) };
  }
  /* A symbol with its body's middle at x, y. */
  function part(name, x, y, z, q, c) { var f = { k: 'sci', id: 'sym', o: name, x: 0, y: 0, z: z, c: c || '#263331', w: 4, l: 0 }; if (q) f.q = q; var p = place(f); f.x = x - p.c[0]; f.y = y - p.c[1]; return f; }
  /* Which way a wire runs past a point: 0 across, 1 down, or null when none is near. Also where it is, to sit a part on it. */
  function track(ink, x, y, reach) {
    var best = null; wires(ink).forEach(function (w) { for (var i = 3; i < w.length; i++) { var d = Math.hypot(w[i][0] - x, w[i][1] - y); if (d <= reach && (!best || d < best.d)) { var k = Math.min(w.length - 1, i + 2), j = Math.max(0, i - 2), dx = Math.abs(w[k][0] - w[j][0]), dy = Math.abs(w[k][1] - w[j][1]); best = { d: d, x: w[i][0], y: w[i][1], q: dy > 2 * dx ? 1 : dx > 2 * dy ? 0 : null }; } } });
    return best && best.q !== null ? best : null;
  }
  /* The nearest place a wire can start or end: a leg of a part, or a wire that is already there. */
  function snap(ink, x, y, reach) {
    var best = null; function offer(q, d) { if (d <= reach && (!best || d < best.d)) best = { d: d, x: q[0], y: q[1] }; }
    ink.forEach(function (f) { if (f.k !== 'sci' || f.id !== 'sym') return; var p = place(f); [-1, 1].forEach(function (s) { var q = [p.c[0] + s * p.end * p.u[0], p.c[1] + s * p.end * p.u[1]]; offer(q, 0.5 * Math.hypot(q[0] - x, q[1] - y)); }); });
    if (!best) wires(ink).forEach(function (w) { w.forEach(function (q) { offer(q, Math.hypot(q[0] - x, q[1] - y)); }); });
    return best;
  }
  return { wire: wire, solve: solve, lit: lit, circuit: circuit, shape: shape, model: model, words: words, mark: mark, symbol: symbol, cell: cell, part: part, place: place, track: track, snap: snap, SHAPES: SHAPES, PARTS: ['Cell', 'Battery', 'Lamp', 'Resistor', 'Switch', 'Ammeter', 'Voltmeter', 'Variable resistor', 'Motor', 'Fuse', 'Diode', 'LED', 'Thermistor', 'LDR'] };
})();
if (typeof module !== 'undefined') module.exports = IBoardCheck;
