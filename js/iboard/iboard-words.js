/* Paisley iBoard: questions written in words, worked out step by step. No page in it, so node can test it
   (functions/test/iboard-words.test.js).
     read(text)     [{ n, text, eqs, ans }]   the questions in a paste; ans is null when one cannot be read
     answer(q)      { graph: 'y = ...; y = ...', lines } | { figure: 'cylinder 3 x 8 cm', lines } | { lines } | null
     wordy(text)    is this a sentence, and not a short command such as "cube 5"
   It only answers when one reading fits. When two readings give different answers, or a number is left that
   might matter, it says nothing: a wrong answer in front of a class is worse than none. */
var IBoardWords = (function () {
  'use strict';
  var M = IBoardMaths, F = IBoardFormulas, num = F.num, eq = F.eq, fmt = M.fmt, eqs = M.eqs, P = M.polyText, at = M.at, X = ' \u00d7 ', D = ' \u00f7 ';
  var N = '-?\\d+(?:\\.\\d+)?';
  function br(n) { return n < 0 ? '(' + fmt(n) + ')' : fmt(n); }
  function plain(t) { return M.letters(t).replace(/[\u2212\u2013\u2014]/g, '-').replace(/[\u2018\u2019]/g, "'").replace(/(\d),(?=\d{3}\b)/g, '$1').replace(/\s+/g, ' ').trim(); }
  /* The marks for a question are not part of it. */
  function unmarked(t) { return t.replace(/\[\s*\d+[^\]]*\]|\(\s*\d+\s*marks?\s*\)|\s\(\d{1,2}\)\s*$/gi, ' '); }

  /* ---------- curves and lines ---------- */
  function slope(p) { var d = p.slice(1).map(function (c, i) { return c * (i + 1); }); return d.length ? M.trim(d) : [0]; }
  function whole(p) { return [0].concat(p.map(function (c, i) { return c / (i + 1); })); }
  /* A sum with its fractions kept: x³/3, not 0.333x³ */
  function wholeText(p) {
    var o = ''; for (var i = p.length - 1; i >= 0; i--) { var c = p[i]; if (!c) continue; var n = i + 1, a = Math.abs(c), t = P([].concat(Array(n).fill(0), 1)), q = a / n, s = Math.abs(q * 1000 - Math.round(q * 1000)) < 1e-9 ? (q === 1 ? '' : fmt(q)) + t : (a === 1 ? '' : fmt(a)) + t + '/' + n; o += o ? (c < 0 ? ' \u2212 ' : ' + ') + s : (c < 0 ? '\u2212' : '') + s; }
    return o || '0';
  }
  function plug(p, n) { var o = ''; for (var i = p.length - 1; i >= 0; i--) { if (!p[i] && p.length > 1) continue; var c = Math.abs(p[i]), t = i ? (c === 1 ? '' : fmt(c) + X) + br(n) + (i > 1 ? P([].concat(Array(i).fill(0), 1)).slice(1) : '') : fmt(c); o += o ? (p[i] < 0 ? ' \u2212 ' : ' + ') + t : (p[i] < 0 ? '\u2212' : '') + t; } return o; }
  function lineThrough(m, x, y) { return [y - m * x, m]; }
  function value(s, letter) { var m = s.match(new RegExp('(?:at|when|where|if|for|point|given|that|with|has)\\s+(?:the\\s+)?(?:point\\s+)?(?:where\\s+)?' + letter + '\\s*(?:=|is|equals)\\s*(' + N + ')(?![\\d.]*\\d)(?!\\s*(?:[xy(^*+/]|-\\s*[\\dxy]))')); return m ? Number(m[1]) : null; }
  function points(s) { var o = [], m, rx = new RegExp('\\(\\s*(' + N + ')\\s*,\\s*(' + N + ')\\s*\\)', 'g'); while ((m = rx.exec(s))) o.push([Number(m[1]), Number(m[2])]); return o; }
  function limits(s) { var m = s.match(new RegExp('(?:x\\s*=\\s*)?(' + N + ')\\s*(?:and|to|,)\\s*(?:the line )?x\\s*=\\s*(' + N + ')')) || s.match(new RegExp('(?:from|between)\\s*(?:the lines? )?(?:x\\s*=\\s*)?(' + N + ')\\s*(?:and|to)\\s*(' + N + ')')) || s.match(new RegExp('(' + N + ')\\s*(?:<=?|\u2264)\\s*x\\s*(?:<=?|\u2264)\\s*(' + N + ')')); return m && Number(m[1]) !== Number(m[2]) ? [Number(m[1]), Number(m[2])].sort(function (a, b) { return a - b; }) : null; }
  function area(p, a, b, L) {
    /* where the sign changes, the parts are added, not taken away */
    var I = whole(p), cuts = [a].concat(M.roots(p).filter(function (r) { return r > a + 1e-9 && r < b - 1e-9; }), [b]), sum = 0, bits = [];
    L.push('Integrate:  ' + wholeText(p));
    cuts.slice(1).forEach(function (c, i) { var d = cuts[i], u = at(I, c), v = at(I, d), k = Math.abs(u - v); sum += k; bits.push(k); L.push('From ' + fmt(d) + ' to ' + fmt(c) + ':  ' + fmt(u) + ' \u2212 ' + br(v) + ' ' + eqs(u - v) + (u < v ? ', so the area is ' + fmt(k) : '')); });
    L.push(bits.length > 1 ? 'Area = ' + bits.map(fmt).join(' + ') + ' ' + eqs(sum) + ' square units' : 'Area ' + eqs(sum) + ' square units'); return L;
  }
  function solveOne(e, s) {
    /* one letter only: "Solve 3x + 5 = 20" */
    var p = e.p, L = [e.src || e.text], v = 'x'; if (!p || p.length < 2) return null;
    if (p.length === 2) { if (p[0]) L.push('Move the numbers to one side:  ' + P([0, Math.abs(p[1])], v) + ' = ' + fmt(p[1] < 0 ? p[0] : -p[0])); if (Math.abs(p[1]) !== 1) L.push('Divide by ' + fmt(Math.abs(p[1]))); return { lines: L.concat('x ' + eqs(p[0] ? -p[0] / p[1] : 0)) }; }
    if (p[p.length - 1] < 0) p = p.map(function (c) { return -c; });
    L.push(P(p) + ' = 0'); var r = M.roots(p), f = p.length === 3 && M.factors(p, v), d = p.length === 3 && p[1] * p[1] - 4 * p[2] * p[0];
    if (f) L.push(f + ' = 0'); else if (p.length === 3) { L.push('b\u00b2 \u2212 4ac = ' + br(p[1]) + '\u00b2 \u2212 4' + X + br(p[2]) + X + br(p[0]) + ' ' + eqs(d)); if (d < 0) return { graph: 'y = ' + src(p), lines: L.concat('This is less than 0, so there are no real answers') }; L.push('x = (' + fmt(-p[1]) + ' \u00b1 \u221a' + fmt(d) + ')' + D + fmt(2 * p[2])); }
    if (!r.length) return null; return { graph: 'y = ' + src(p), lines: L.concat(r.map(function (n) { return 'x ' + eqs(n); }).join('  or  ')) };
  }
  function src(p) { return M.write(p); }
  /* what stands in front of a bracket */
  function sizeOf(m) { return m === 1 ? '' : m === -1 ? '\u2212' : fmt(m); }
  function straight(s) {
    /* lines made from points and gradients, and what lies between two points */
    var Q = points(s), g = s.match(new RegExp('gradient (?:of |is |= ?)*(' + N + ')(?:\\s*/\\s*(\\d+))?')), L, m;
    if (/midpoint|mid-point/.test(s) && Q.length === 2) { m = [(Q[0][0] + Q[1][0]) / 2, (Q[0][1] + Q[1][1]) / 2]; return { lines: ['Midpoint = ((x\u2081 + x\u2082)/2, (y\u2081 + y\u2082)/2)', '= ((' + fmt(Q[0][0]) + ' + ' + br(Q[1][0]) + ')/2, (' + fmt(Q[0][1]) + ' + ' + br(Q[1][1]) + ')/2)', '= ' + M.dot(m)] }; }
    if (/distance|length|how far/.test(s) && Q.length === 2) { var a = Q[1][0] - Q[0][0], b = Q[1][1] - Q[0][1]; return { lines: ['Distance = \u221a((x\u2082 \u2212 x\u2081)\u00b2 + (y\u2082 \u2212 y\u2081)\u00b2)', '= \u221a(' + br(a) + '\u00b2 + ' + br(b) + '\u00b2)', '= \u221a' + fmt(a * a + b * b), eqs(Math.sqrt(a * a + b * b))] }; }
    if (!/line|gradient/.test(s)) return null;
    if (Q.length === 2 && !/perpendicular|parallel|curve|circle/.test(s)) {
      if (Q[0][0] === Q[1][0]) return { lines: ['Both points have x = ' + fmt(Q[0][0]), 'The line goes straight up:  x = ' + fmt(Q[0][0]), 'It has no gradient'] };
      m = (Q[1][1] - Q[0][1]) / (Q[1][0] - Q[0][0]); L = ['Gradient = (' + fmt(Q[1][1]) + ' \u2212 ' + br(Q[0][1]) + ')' + D + '(' + fmt(Q[1][0]) + ' \u2212 ' + br(Q[0][0]) + ') ' + eqs(m)]; return through(m, Q[0], L);
    }
    if (g && Q.length === 1 && !/perpendicular|parallel|curve/.test(s)) return through(g[2] ? g[1] / g[2] : Number(g[1]), Q[0], []);
    return null;
  }
  function through(m, q, L) { var p = lineThrough(m, q[0], q[1]); return { graph: 'y = ' + src(p), lines: L.concat('y \u2212 y\u2081 = m(x \u2212 x\u2081)', 'y \u2212 ' + br(q[1]) + ' = ' + sizeOf(m) + '(x \u2212 ' + br(q[0]) + ')', 'y = ' + P(p)) }; }
  function curves(q, s) {
    var E, two, e, p, d, L, x0, y0, m, y, r, lim, axis = /x[- ]?axis/.test(s);
    try { E = M.curves(q.eqs.join('; ')); } catch (err) { return null; }
    if (E.length > 2) return null; two = E.length === 2;
    if (/\barea\b/.test(s)) {
      lim = limits(s); var A = E[0].p, B = two ? E[1].p : [0]; if (!A || !B || (!two && !axis && !lim)) return null;
      p = M.trim(Array.from({ length: Math.max(A.length, B.length) }, function (_, i) { return (A[i] || 0) - (B[i] || 0); })); L = E.map(function (k) { return k.text; });
      if (!lim) { r = M.roots(p); if (r.length < 2) return null; lim = [r[0], r[r.length - 1]]; L.push((two ? 'They meet where ' : 'It meets the x axis where ') + P(p) + ' = 0', r.map(function (n) { return 'x ' + eqs(n); }).join('  or  ')); }
      if (two) L.push('Take one from the other:  ' + P(p)); return { graph: q.eqs.join('; '), lines: area(p, lim[0], lim[1], L), see: lim };
    }
    if (two) return { graph: q.eqs.join('; '), lines: M.working(q.eqs.join('; ')) };
    e = E[0]; p = e.p; if (!p) return null; if (q.eqs[0].indexOf('y') < 0 && !/f\s*\(\s*x/i.test(q.eqs[0])) { e = { p: p, text: e.text, src: tidy(q.eqs[0]) }; return /\bsolve|find|value|root|work out/.test(s) ? solveOne(e, s) : null; }
    d = slope(p); x0 = value(s, 'x'); y0 = value(s, 'y'); var pt = points(s)[0]; if (x0 === null && pt) { if (Math.abs(at(p, pt[0]) - pt[1]) > 1e-6) pt = pt.concat('off'); else x0 = pt[0]; }
    if (/tangent|normal/.test(s)) {
      if (x0 === null) return null; y = at(p, x0); m = at(d, x0); L = [e.text, 'dy/dx = ' + P(d), 'When x = ' + fmt(x0) + ':  y ' + eqs(y) + ',  gradient ' + eqs(m)];
      if (/normal/.test(s) && !/tangent/.test(s)) { if (!m) return { graph: q.eqs[0] + '; x = ' + x0, lines: L.concat('The curve is level here, so the normal goes straight up', 'x = ' + fmt(x0)) }; L.push('Gradient of the normal = \u22121' + D + br(m) + ' ' + eqs(-1 / m)); m = -1 / m; }
      r = lineThrough(m, x0, y); return { graph: q.eqs[0] + '; y = ' + src(r), lines: L.concat('y \u2212 ' + br(y) + ' = ' + sizeOf(M.trim([m])[0]) + '(x \u2212 ' + br(x0) + ')', 'y = ' + P(M.trim(r))) };
    }
    if (/perpendicular|parallel/.test(s) && pt && p.length === 2) { m = p[1]; L = [e.text, 'Gradient = ' + fmt(m)]; if (/perpendicular/.test(s)) { if (!m) return null; L.push('Perpendicular gradient = \u22121' + D + br(m) + ' ' + eqs(-1 / m)); m = -1 / m; } else L.push('Parallel lines have the same gradient'); r = through(m, pt, L); r.graph = q.eqs[0] + '; ' + r.graph; return r; }
    if (/turning|stationary|maximum|minimum|vertex|greatest|least/.test(s)) {
      if (p.length < 3) return null; r = M.roots(d); if (!r.length) return { graph: q.eqs[0], lines: [e.text, 'dy/dx = ' + P(d), 'This is never 0, so there are no turning points'] };
      var d2 = slope(d); L = [e.text, 'dy/dx = ' + P(d), P(d) + ' = 0', r.map(function (n) { return 'x ' + eqs(n); }).join('  or  '), 'd\u00b2y/dx\u00b2 = ' + P(d2)];
      return { graph: q.eqs[0], lines: L.concat(r.map(function (n) { var k = M.trim([at(d2, n)])[0]; return M.dot([n, at(p, n)]) + (k ? ' is a ' + (k > 0 ? 'minimum' : 'maximum') + ', because d\u00b2y/dx\u00b2 = ' + fmt(k) : ': d\u00b2y/dx\u00b2 is 0, so look at each side'); })) };
    }
    if (/different|derivative|dy\s*\/\s*dx|gradient|rate of change|slope/.test(s)) {
      if (p.length === 2 && x0 === null) return { graph: q.eqs[0], lines: [e.text, 'y = mx + c, and m is the gradient', 'Gradient = ' + fmt(p[1])] };
      if (pt && pt[2]) return null; L = [e.text, 'Multiply by the power, then take 1 from the power', 'dy/dx = ' + P(d)]; if (x0 !== null) L.push('When x = ' + fmt(x0) + ':  dy/dx = ' + plug(d, x0), 'Gradient ' + eqs(at(d, x0))); else if (/gradient|slope/.test(s) && !/different|derivative|dy/.test(s) && /\bat\b/.test(s)) return null; return { graph: q.eqs[0], lines: L, see: x0 === null ? null : [x0] };
    }
    if (/integra/.test(s)) { lim = limits(s); if (lim) { var I = whole(p); return { graph: q.eqs[0], lines: [e.text, 'Integral = ' + wholeText(p), 'At x = ' + fmt(lim[1]) + ':  ' + fmt(at(I, lim[1])), 'At x = ' + fmt(lim[0]) + ':  ' + fmt(at(I, lim[0])), 'Answer = ' + fmt(at(I, lim[1])) + ' \u2212 ' + br(at(I, lim[0])) + ' ' + eqs(at(I, lim[1]) - at(I, lim[0]))] }; } return { graph: q.eqs[0], lines: [e.text, 'Add 1 to the power, then divide by the new power', 'Integral = ' + wholeText(p) + ' + c'] }; }
    if (axis || /y[- ]?axis|\bax[ei]s\b|\broots?\b/.test(s)) {
      L = [e.text]; if (/y[- ]?axis|axes/.test(s)) L.push('On the y axis x = 0:  y ' + eqs(p[0]), 'It crosses the y axis at (0, ' + fmt(p[0]) + ')');
      if (axis || /axes|root/.test(s)) { r = p.length > 1 ? M.roots(p) : []; L.push('On the x axis y = 0:  ' + P(p) + ' = 0'); var fa = p.length === 3 && M.factors(p, 'x'); if (fa) L.push(fa + ' = 0'); else if (p.length === 3 && r.length) L.push('x = (' + fmt(-p[1]) + ' \u00b1 \u221a' + fmt(p[1] * p[1] - 4 * p[2] * p[0]) + ')' + D + br(2 * p[2])); L.push(r.length ? r.map(function (n) { return 'x ' + eqs(n); }).join('  or  ') : 'This has no real answers', r.length ? 'It ' + (r.length === 1 && p.length === 3 ? 'touches' : 'crosses') + ' the x axis at ' + r.map(function (n) { return M.dot([n, 0]); }).join(' and ') : 'It never reaches the x axis'); }
      return { graph: q.eqs[0], lines: L };
    }
    if (x0 !== null && /value|find|calculate|work out|what/.test(s)) return { graph: q.eqs[0], lines: [e.text, 'When x = ' + fmt(x0) + ':  y = ' + plug(p, x0), 'y ' + eqs(at(p, x0))], see: [x0] };
    if (y0 !== null && /value|find|calculate|work out|what/.test(s)) { var z = M.trim(p.map(function (c, i) { return i ? c : c - y0; })); r = solveOne({ p: z, text: '', src: fmt(y0) + ' = ' + P(p) }, s); if (!r) return null; return { graph: q.eqs[0], lines: [e.text, 'When y = ' + fmt(y0) + ':'].concat(r.lines) }; }
    return { graph: q.eqs[0], lines: M.working(q.eqs[0]) };
  }
  function tidy(t) { return t.replace(/\s+/g, ' ').replace(/\^2(?!\d)/g, '\u00b2').replace(/\^3(?!\d)/g, '\u00b3').replace(/([xy])2\b/g, '$1\u00b2').replace(/-/g, '\u2212').trim(); }

  /* ---------- shapes ---------- */
  var LEN = { mm: 0.001, millimetre: 0.001, cm: 0.01, centimetre: 0.01, m: 1, metre: 1, meter: 1, km: 1000, kilometre: 1000, 'in': 0.0254, inch: 0.0254, ft: 0.3048, feet: 0.3048 }, SHORT = { millimetre: 'mm', centimetre: 'cm', metre: 'm', meter: 'm', kilometre: 'km', inch: 'in', feet: 'ft' };
  var LU = '(mm|millimetres?|cm|centimetres?|km|kilometres?|metres?|meters?|m|inch|in|ft|feet)?(?![a-z\u00b2\u00b3^\\d])', SHAPES = [['cube', /\bcubes?\b/], ['box', /cuboid|\brectangular (?:box|tank|block|prism|container|room)|\bbox\b/], ['cylinder', /cylind/], ['frustum', /frustum/], ['cone', /\bcones?\b|conical/], ['hemisphere', /hemispher/], ['sphere', /(?:^|[^i])spher|\bball\b/], ['semicircle', /semi-?circ/], ['sector', /\bsector\b|\barc\b/], ['circle', /\bcirc(?:le|ular)\b/], ['trapezium', /trapezi/], ['parallelogram', /parallelogram/], ['pyramid', /pyramid/], ['triangle', /triang/], ['square', /\bsquare\b(?! (?:met|cent|unit|kilo|mill))/], ['rectangle', /rectang/]];
  var PART = [['R', 'bottom radius|larger radius|base radius of the frustum'], ['r2', 'top radius|smaller radius'], ['r', 'radius|radii'], ['d', 'diameter'], ['l', 'slant height|slant length'], ['h', 'perpendicular height|vertical height|height'], ['L', 'length'], ['w', 'width|breadth'], ['b', 'base'], ['s', 'side length|sides?|edges?'], ['hyp', 'hypotenuse|longest side']];
  /* What a question about a shape wants: whichever is named first. */
  function goal(t) {
    if (/curved/.test(t)) return 'curved'; t = t.replace(/length of (?:an|the) arc|arc length/, 'arc'); var best = null;
    [['surface', 'surface area|total area'], ['volume', 'volume|capacity'], ['circumference', 'circumference'], ['perimeter', 'perimeter'], ['arc', 'arc'], ['area', 'area']].concat(PART).forEach(function (k) { var m = t.match(new RegExp('\\b(?:' + k[1] + ')\\b')); if (m && (!best || m.index < best[0])) best = [m.index, k[0]]; });
    return best && best[1];
  }
  function shapes(s) {
    var S = SHAPES.filter(function (k) { return k[1].test(s); }).map(function (k) { return k[0]; }), one = S[0], v = {}, unit = '', rest = s, m, want;
    if (one === 'cone' && /cylind/.test(s)) return null;
    if (S.indexOf('sector') >= 0) S = one = ['sector']; if (S.indexOf('pyramid') >= 0) S = ['pyramid']; if (/right[- ]angled? triang|triang/.test(s) && S.indexOf('triangle') >= 0) S = S.filter(function (k) { return k === 'triangle' || k !== 'square'; });
    if (S[0] === 'cylinder' || S[0] === 'cone' || S[0] === 'frustum' || S[0] === 'hemisphere') S = S.filter(function (k) { return k !== 'circle'; }); if (S.indexOf('box') >= 0) S = S.filter(function (k) { return k !== 'rectangle'; });
    if (S.length !== 1 || /\bcost|paint|fill|per |rate|remain|shaded|melt|recast|\btwo\b|\bthree (?!sides)|similar|scale|mass|weigh|density|inside|cut (?:out|from)|\brolls?\b/.test(s)) return null; one = S[0];
    want = goal(target(s)); if (!want) return null;
    function take(n, u, power) { u = (u || '').replace(/s$/, ''); u = SHORT[u] || u; if (u && !unit) unit = u; else if (u && u !== unit) n = n * Math.pow(LEN[u] / LEN[unit], power || 1); return Number(n.toPrecision(12)); }
    function grab(rx, f) { rest = rest.replace(rx, function () { f(arguments); return ' ; '; }); }
    grab(new RegExp('(' + N + ')\\s*' + LU + '\\s*(?:x|by|\u00d7)\\s*(' + N + ')\\s*' + LU + '(?:\\s*(?:x|by|\u00d7)\\s*(' + N + ')\\s*' + LU + ')?'), function (a) { v.all = [take(+a[1], a[2] || a[4] || a[6]), take(+a[3], a[4] || a[2] || a[6])].concat(a[5] ? take(+a[5], a[6]) : []); });
    if (want !== 'volume' && (m = rest.match(/(?:volume|capacity)\b(?:(?!radi|diam|height|side|base|with|length|edge|angle|wide|long|high)[^\d;.]){0,30}?(\d+(?:\.\d+)?)\s*(?:(mm|cm|m|km)\s*\^?[3\u00b3]|cubic (centimetre|metre|millimetre)s?)?/)) ) { v.V = take(+m[1], m[2] || m[3], 3); rest = rest.replace(m[0], ' ; '); }
    if (want !== 'area' && want !== 'surface' && want !== 'curved' && (m = rest.match(/(surface area|area)\b(?:(?!radi|diam|height|side|base|with|length|edge|angle|wide|long|high)[^\d;.]){0,30}?(\d+(?:\.\d+)?)\s*(?:(mm|cm|m|km)\s*\^?[2\u00b2]|square (centimetre|metre|millimetre)s?)?/)) ) { v.A = take(+m[2], m[3] || m[4], 2); rest = rest.replace(m[0], ' ; '); }
    if ((m = rest.match(new RegExp('circumference\\b[^\\d;.]{0,20}?(' + N + ')\\s*' + LU)))) { v.C = take(+m[1], m[2]); rest = rest.replace(m[0], ' ; '); }
    if (want !== 'perimeter' && (m = rest.match(new RegExp('perimeter\\b[^\\d;.]{0,30}?(' + N + ')\\s*' + LU)))) { v.Pm = take(+m[1], m[2]); rest = rest.replace(m[0], ' ; '); }
    if ((m = rest.match(/(\d+(?:\.\d+)?)\s*(?:\u00b0|degrees?)/))) { v.angle = +m[1]; rest = rest.replace(m[0], ' ; '); }
    if ((m = rest.match(new RegExp('parallel sides\\b[^\\d;.]{0,30}?(' + N + ')\\s*' + LU + '\\s*(?:and|,)\\s*(' + N + ')\\s*' + LU)))) { v.par = [take(+m[1], m[2] || m[4]), take(+m[3], m[4] || m[2])]; rest = rest.replace(m[0], ' ; '); }
    if ((m = rest.match(new RegExp('(radii|sides)\\b[^\\d;.]{0,30}?(' + N + ')\\s*' + LU + '\\s*(?:and|,)\\s*(' + N + ')\\s*' + LU + '(?:\\s*(?:and|,|, and)\\s*(' + N + ')\\s*' + LU + ')?')))) { v.many = [take(+m[2], m[3] || m[5] || m[7]), take(+m[4], m[5] || m[3] || m[7])].concat(m[6] ? take(+m[6], m[7]) : []); rest = rest.replace(m[0], ' ; '); }
    PART.forEach(function (k) {
      if ((m = rest.match(new RegExp('\\b(?:' + k[1] + ')\\b(?:\\s*(?:of|is|was|=|:|has|equal to|measures|the|its|a|circular|end|length|side))*\\s*(' + N + ')\\s*' + LU)))) { v[k[0]] = take(+m[1], m[2]); rest = rest.replace(m[0], ' ; '); return; }
      if ((m = rest.match(new RegExp('(' + N + ')\\s*' + LU + '\\s*(?:in |for the )?(?:' + k[1] + ')\\b')))) { v[k[0]] = take(+m[1], m[2]); rest = rest.replace(m[0], ' ; '); }
    });
    [['h', 'high|tall|deep'], ['w', 'wide'], ['L', 'long']].forEach(function (k) { if ((m = rest.match(new RegExp('(' + N + ')\\s*' + LU + '\\s*(?:' + k[1] + ')\\b')))) { v[k[0]] = take(+m[1], m[2]); rest = rest.replace(m[0], ' ; '); } });
    if (/\d/.test(rest.replace(/\d+\s*(?:d\.?p|decimal|significant|s\.?f)[^;]*|3\.14\d*|22\s*\/\s*7/g, ''))) return null; /* a number is left over that may matter */
    var pre = []; if (v.d !== undefined && v.r === undefined) { v.r = v.d / 2; pre.push('Radius = ' + num(v.d) + D + '2 = ' + num(v.r) + (unit ? ' ' + unit : '')); }
    var U = unit ? ' ' + unit : '';
    function fig(cmd) { return { figure: cmd + U, lines: pre, want: want }; }
    function calc(id, o) { var c = F.by(id); return { lines: pre.concat(c.work(o).map(function (l) { return unit ? l.replace(/\bcm/g, unit) : l.replace(/ cm[\u00b2\u00b3]?/g, ''); })) }; }
    function has() { return Array.prototype.every.call(arguments, function (k) { return v[k] !== undefined; }); }
    function free(l) { return { lines: pre.concat(l) }; }
    var a, b, t, S2 = v.all || [];
    if (one === 'cylinder') { if (has('r', 'h')) return want === 'curved' ? calc('cylc', { r: v.r, h: v.h }) : fig('cylinder ' + v.r + ' x ' + v.h); if (has('V') && (has('r') || has('h')) && /^[rhd]$/.test(want)) return doubled(calc('cylv', { V: v.V, r: v.r, h: v.h }), want); return null; }
    if (one === 'cone') { if (has('r', 'l') && !has('h')) { if (want === 'curved') return calc('conec', { r: v.r, l: v.l }); if (v.l <= v.r) return null; b = Math.sqrt(v.l * v.l - v.r * v.r); a = free(['Height = \u221a(' + num(v.l) + '\u00b2 \u2212 ' + num(v.r) + '\u00b2) ' + eq(b) + U]); if (want === 'h') return a; if (want === 'volume') return free(a.lines.slice(pre.length).concat(['Volume = 1/3' + X + '\u03c0r\u00b2h', '= 1/3' + X + '\u03c0' + X + num(v.r) + '\u00b2' + X + num(b), eq(Math.PI * v.r * v.r * b / 3) + U + (U ? '\u00b3' : '')])); if (want === 'surface') return free(['Surface area = \u03c0r\u00b2 + \u03c0rl', '= \u03c0' + X + num(v.r) + '\u00b2 + \u03c0' + X + num(v.r) + X + num(v.l), eq(Math.PI * v.r * (v.r + v.l)) + U + (U ? '\u00b2' : '')]); return null; } if (has('r', 'h')) return fig('cone ' + v.r + ' x ' + v.h); if (has('V') && (has('r') || has('h')) && /^[rhd]$/.test(want)) return doubled(calc('conev', { V: v.V, r: v.r, h: v.h }), want); return null; }
    if (one === 'frustum') { if (has('R', 'r2', 'h')) return fig('frustum ' + v.R + ' x ' + v.r2 + ' x ' + v.h); if (v.many && has('h')) return fig('frustum ' + Math.max(v.many[0], v.many[1]) + ' x ' + Math.min(v.many[0], v.many[1]) + ' x ' + v.h); return null; }
    if (one === 'sphere') { if (has('r')) return fig('sphere ' + v.r); if (has('V')) return doubled(calc('sphv', { V: v.V }), want); if (has('A')) return doubled(calc('spha', { A: v.A }), want); return null; }
    if (one === 'hemisphere') { if (!has('r')) return null; if (want === 'volume') return free(['Volume = 2/3' + X + '\u03c0r\u00b3', '= 2/3' + X + '\u03c0' + X + num(v.r) + '\u00b3', eq(2 / 3 * Math.PI * Math.pow(v.r, 3)) + U + (U ? '\u00b3' : '')]); if (want === 'surface') return free(['Curved part = 2\u03c0r\u00b2,  flat part = \u03c0r\u00b2', 'Surface area = 3' + X + '\u03c0' + X + num(v.r) + '\u00b2', eq(3 * Math.PI * v.r * v.r) + U + (U ? '\u00b2' : '')]); if (want === 'curved') return free(['Curved surface = 2' + X + '\u03c0' + X + num(v.r) + '\u00b2', eq(2 * Math.PI * v.r * v.r) + U + (U ? '\u00b2' : '')]); return null; }
    if (one === 'circle') { if (has('r')) return fig('circle ' + v.r); if (has('A')) return doubled(calc('carea', { A: v.A }), want, function (r) { return want === 'circumference' ? ['Circumference = 2' + X + '\u03c0' + X + num(r) + ' ' + eq(2 * Math.PI * r) + U] : []; }); if (has('C')) return doubled(calc('circ', { C: v.C }), want, function (r) { return want === 'area' ? ['Area = \u03c0' + X + num(r) + '\u00b2 ' + eq(Math.PI * r * r) + U + (U ? '\u00b2' : '')] : []; }); return null; }
    if (one === 'semicircle') { if (!has('r')) return null; if (want === 'area') return free(['Area = \u00bd' + X + '\u03c0' + X + num(v.r) + '\u00b2', eq(Math.PI * v.r * v.r / 2) + U + (U ? '\u00b2' : '')]); if (want === 'perimeter') return free(['Perimeter = \u03c0r + 2r, the curve and the straight side', '= \u03c0' + X + num(v.r) + ' + 2' + X + num(v.r), eq((Math.PI + 2) * v.r) + U]); return null; }
    if (one === 'sector') { if (!has('r', 'angle')) return null; if (want === 'arc') return calc('arc', { '\u03b8': v.angle, r: v.r }); if (want === 'area') return calc('sector', { '\u03b8': v.angle, r: v.r }); if (want === 'perimeter') { a = v.angle / 180 * Math.PI * v.r; return free(['Arc = ' + num(v.angle) + '/360' + X + '2\u03c0' + X + num(v.r) + ' ' + eq(a) + U, 'Perimeter = arc + 2r = ' + num(a) + ' + 2' + X + num(v.r), eq(a + 2 * v.r) + U]); } return null; }
    if (one === 'cube') { t = has('s') ? v.s : has('L') ? v.L : undefined; if (t !== undefined) return fig('cube ' + t); if (has('V')) return free(['Volume = side\u00b3', 'side = \u221b' + num(v.V), 'side ' + eq(Math.cbrt(v.V)) + U]); if (has('A')) return free(['Surface area = 6' + X + 'side\u00b2', 'side\u00b2 = ' + num(v.A) + D + '6 ' + eq(v.A / 6), 'side ' + eq(Math.sqrt(v.A / 6)) + U]); return null; }
    if (one === 'box') { if (S2.length === 3) return fig('cuboid ' + S2.join(' x ')); if (has('L', 'w', 'h')) return fig('cuboid ' + [v.L, v.w, v.h].join(' x ')); if (has('V')) { t = [['L', 'Length'], ['w', 'Width'], ['h', 'Height']]; b = t.filter(function (k) { return !has(k[0]); }); if (b.length !== 1) return null; a = t.filter(function (k) { return has(k[0]); }).map(function (k) { return v[k[0]]; }); return free(['Volume = length' + X + 'width' + X + 'height', b[0][1] + ' = ' + num(v.V) + D + '(' + num(a[0]) + X + num(a[1]) + ')', b[0][1] + ' ' + eq(v.V / a[0] / a[1]) + U]); } return null; }
    if (one === 'square') { t = has('s') ? v.s : v.L; if (t !== undefined) return fig('square ' + t); if (has('A')) return free(['Area = side\u00b2', 'side = \u221a' + num(v.A), 'side ' + eq(Math.sqrt(v.A)) + U]); return null; }
    if (one === 'rectangle') { if (S2.length === 2) return fig('rectangle ' + S2.join(' x ')); if (has('L', 'w')) return fig('rectangle ' + v.L + ' x ' + v.w); if (v.Pm && has('L') !== has('w')) { t = has('L') ? v.L : v.w; b = has('L') ? 'Width' : 'Length'; if (v.Pm / 2 <= t) return null; return free(['Perimeter = 2' + X + '(length + width)', 'length + width = ' + num(v.Pm) + D + '2 = ' + num(v.Pm / 2), b + ' = ' + num(v.Pm / 2) + ' \u2212 ' + num(t) + ' ' + eq(v.Pm / 2 - t) + U]); } if (has('A') && has('L') !== has('w')) { t = has('L') ? v.L : v.w; b = has('L') ? 'Width' : 'Length'; return free(['Area = length' + X + 'width', b + ' = ' + num(v.A) + D + num(t), b + ' ' + eq(v.A / t) + U]); } return null; }
    if (one === 'parallelogram') { if (has('b', 'h') && want === 'area') return calc('para', { b: v.b, h: v.h }); if (has('A') && has('b') !== has('h')) return calc('para', { A: v.A, b: v.b, h: v.h }); return null; }
    if (one === 'trapezium') { t = v.par || v.many; if (!t || t.length !== 2 || !has('h') || want !== 'area') return null; return free(['Area = \u00bd(a + b)h', '= \u00bd' + X + '(' + num(t[0]) + ' + ' + num(t[1]) + ')' + X + num(v.h), eq((t[0] + t[1]) / 2 * v.h) + U + (U ? '\u00b2' : '')]); }
    if (one === 'pyramid') { if (want !== 'volume' || !has('h')) return null; if (/square/.test(s) && (has('s') || has('b') || has('L'))) { t = has('s') ? v.s : has('b') ? v.b : v.L; a = calc('pyramid', { A: t * t, h: v.h }); a.lines.unshift('Area of the base = ' + num(t) + '\u00b2 = ' + num(t * t) + U + (U ? '\u00b2' : '')); return a; } if (has('A')) return calc('pyramid', { A: v.A, h: v.h }); return null; }
    if (one === 'triangle') {
      var right = /right/.test(s); if (v.many && v.many.length === 3) return fig('triangle ' + v.many.join(' '));
      if (right && (want === 'hyp' || has('hyp'))) { if (v.many && v.many.length === 2 && !has('hyp')) return calc('pyth', { a: v.many[0], b: v.many[1] }); t = ['s', 'b', 'h', 'L'].filter(function (k) { return has(k); }).map(function (k) { return v[k]; }); if (has('hyp') && t.length === 1) return calc('pyth', { c: v.hyp, a: t[0] }); if (t.length === 2 && !has('hyp')) return calc('pyth', { a: t[0], b: t[1] }); return null; }
      if (has('b', 'h') && want === 'area') return calc('trir', { b: v.b, h: v.h }); if (has('A') && has('b') !== has('h')) return calc('trir', { A: v.A, b: v.b, h: v.h }); return null;
    }
    return null;
    function doubled(o, w, more) { var r = o.lines[o.lines.length - 1].match(/^r [=\u2248] (.*?)(?: \D*)?$/), n; if (w === 'd') { if (!r) return null; n = Number(r[1]); o.lines.push('Diameter = 2' + X + num(n) + ' ' + eq(2 * n) + U); } else if (more && r) o.lines = o.lines.concat(more(Number(r[1]))); return o; }
  }

  /* ---------- what is being asked for ---------- */
  var ASK = /\b(?:calculate|find|work out|determine|compute|estimate|deduce|what(?:'s| is| are| was| were| will be| would be)?|how (?=much|far|fast|high|long|deep|many|big))\b/g;
  /* The words after each "find" or "calculate", up to the end of that sentence. */
  function asks(s) { var o = [], m; ASK.lastIndex = 0; while ((m = ASK.exec(s))) { var t = s.slice(m.index).replace(/^(?:calculate|find|work out|determine|compute|estimate|deduce|what(?:'s| is| are| was| were| will be| would be)?)\b/, ''); o.push(t.split(/[?;]|\.(?!\d)/)[0]); } return o; }
  function target(s) { return asks(s).join(' ; '); }

  /* ---------- physics: numbers with units ---------- */
  var UNITS = [
    ['m/s\u00b2', 1, 'm\\s*/\\s*s\\s*(?:\\^\\s*2|\u00b2|2)|m\\s*s\\s*(?:\\^?\\s*-\\s*2|\u207b\u00b2)|met(?:re|er)s? per second (?:squared|per second)'], ['m/s', 1000 / 3600, 'km\\s*/\\s*hr?|kmh|kph|km\\s*h\\s*(?:\\^?-1|\u207b\u00b9)|kilomet(?:re|er)s? per hour'], ['m/s', 1000, 'km\\s*/\\s*s'], ['m/s', 0.01, 'cm\\s*/\\s*s'], ['m/s', 1, 'm\\s*/\\s*s|m\\s*s\\s*(?:\\^?\\s*-\\s*1|\u207b\u00b9)|met(?:re|er)s? per second'],
    ['J/kg \u00b0C', 1, 'j\\s*/\\s*\\(?\\s*kg\\s*[/ ]?\\s*(?:\u00b0\\s*c|k)\\)?|joules? per kilogram per degree(?: celsius)?'], ['J/kg \u00b0C', 1000, 'kj\\s*/\\s*\\(?\\s*kg\\s*[/ ]?\\s*(?:\u00b0\\s*c|k)\\)?'], ['J/kg', 1000, 'kj\\s*/\\s*kg'], ['J/kg', 1, 'j\\s*/\\s*kg'], ['N/kg', 1, 'n\\s*/\\s*kg|newtons? per kilogram'], ['N/m', 1, 'n\\s*/\\s*m(?![m\u00b2^2])|newtons? per met(?:re|er)'], ['N/m', 100, 'n\\s*/\\s*cm(?![\u00b2^2])'], ['Pa', 1, 'n\\s*/\\s*m\\s*(?:\\^\\s*2|\u00b2|2)|pa|pascals?'], ['Pa', 1000, 'kpa|kilopascals?'],
    ['kg/m\u00b3', 1, 'kg\\s*/\\s*m\\s*(?:\\^\\s*3|\u00b3|3)|kilograms? per cubic met(?:re|er)'], ['kg/m\u00b3', 1000, 'g\\s*/\\s*cm\\s*(?:\\^\\s*3|\u00b3|3)|grams? per cubic centimet(?:re|er)'], ['N m', 1, 'n\\s*m|newton[- ]?met(?:re|er)s?'], ['kg m/s', 1, 'kg\\s*m\\s*/\\s*s'], ['N s', 1, 'n\\s*s'], ['\u03a9 m', 1, '(?:\u03a9|ohm)\\s*m(?:et(?:re|er)s?)?'],
    ['m\u00b3', 1e-6, 'cm\\s*(?:\\^\\s*3|\u00b3|3)|cubic centimet(?:re|er)s?|ml'], ['m\u00b3', 1e-3, 'dm\\s*(?:\\^\\s*3|\u00b3|3)|lit(?:re|er)s?'], ['m\u00b3', 1, 'm\\s*(?:\\^\\s*3|\u00b3|3)|cubic met(?:re|er)s?'], ['m\u00b2', 1e-6, 'mm\\s*(?:\\^\\s*2|\u00b2|2)|square millimet(?:re|er)s?'], ['m\u00b2', 1e-4, 'cm\\s*(?:\\^\\s*2|\u00b2|2)|square centimet(?:re|er)s?'], ['m\u00b2', 1, 'm\\s*(?:\\^\\s*2|\u00b2|2)|square met(?:re|er)s?'],
    ['J', 3.6e6, 'kwh'], ['J', 1e6, 'mj|megajoules?'], ['J', 1000, 'kj|kilojoules?'], ['J', 1, 'j|joules?'], ['W', 1e6, 'megawatts?'], ['W', 1e6, 'mw'], ['V', 0.001, 'mv|millivolts?'], ['W', 1000, 'kw|kilowatts?'], ['W', 1, 'w|watts?'], ['V', 1000, 'kv|kilovolts?'], ['V', 1, 'v|volts?'], ['A', 0.001, 'ma|milliamps?|milliamperes?'], ['A', 1, 'a|amps?|amperes?'], ['\u03a9', 1000, 'k\u03a9|kilohms?|kohms?'], ['\u03a9', 1, '\u03a9|ohms?'], ['C', 1, 'c|coulombs?'],
    ['Hz', 1e6, 'mhz|megahertz'], ['Hz', 1000, 'khz|kilohertz'], ['Hz', 1, 'hz|hertz'], ['N', 1000, 'kn|kilonewtons?'], ['N', 1, 'n|newtons?'], ['T', 1, 'teslas?'], ['K', 1, 'k|kelvins?'], ['\u00b0C', 1, '\u00b0\\s*c|degrees? (?:celsius|centigrade|c)'], ['\u00b0', 1, '\u00b0|degrees?'], ['%', 1, '%|per ?cent'], ['turns', 1, 'turns?|coils?'],
    ['kg', 1000, 'tonnes?'], ['kg', 1, 'kg|kilograms?|kilos?'], ['kg', 0.001, 'g|grams?'], ['m', 1000, 'km|kilomet(?:re|er)s?'], ['m', 0.01, 'cm|centimet(?:re|er)s?'], ['m', 0.001, 'mm|millimet(?:re|er)s?'], ['m', 1e-9, 'nm|nanomet(?:re|er)s?'], ['s', 0.001, 'ms|milliseconds?'], ['s', 3600, 'h|hrs?|hours?'], ['s', 60, 'mins?|minutes?'], ['s', 1, 's|secs?|seconds?'], ['m', 1, 'm|met(?:re|er)s?']
  ];
  var UNIT = new RegExp('(-?\\d+(?:\\.\\d+)?)(?:\\s*[x\u00d7*]\\s*10\\s*(?:\\^\\s*(-?\\d+)|([\u207b\u2070\u00b9\u00b2\u00b3\u2074-\u2079]+)))?[\\s-]*(' + UNITS.map(function (u) { return u[2]; }).join('|') + ')(?![a-z\\d\u00b2\u00b3])', 'gi');
  var WHOLE = UNITS.map(function (u) { return new RegExp('^(?:' + u[2] + ')$', 'i'); });
  var TAGS = [['height', /high|height|\btall|above|lift|rais|drop|\bfall|falls|climb|\bup\b|upstairs|cliff|top of/], ['extension', /exten|stretch|compress/], ['wavelength', /wavelength/], ['depth', /deep|depth|below/], ['radius', /radius/], ['length', /\blong|length/], ['distance', /distance|travel|mov|\bfar\b|along|push|pull|run|walk|from the (?:pivot|hinge)|drag/], ['weight', /weigh/], ['useful', /useful|output/], ['total', /total|input|supplied|supply/], ['kinetic', /kinetic/], ['period', /period/], ['primary', /primary|input/], ['secondary', /secondary|output/]];
  function up(t) { return Number(String(t).replace(/./g, function (c) { return c === '\u207b' ? '-' : '\u2070\u00b9\u00b2\u00b3\u2074\u2075\u2076\u2077\u2078\u2079'.indexOf(c); })); }
  function givens(s, said) {
    var o = [], m; if (!said || said.length !== s.length) said = s; UNIT.lastIndex = 0;
    while ((m = UNIT.exec(s))) {
      if (/[a-z]/i.test(s[m.index - 1] || '')) continue; var k = WHOLE.findIndex(function (r) { return r.test(m[4]); }), u = UNITS[k], v = Number(m[1]) * Math.pow(10, m[2] ? Number(m[2]) : m[3] ? up(m[3]) : 0);
      var word = said.slice(m.index, m.index + m[0].length).trim(); if (u[1] === 1e6 && /m[JW]$/.test(word)) { u = [u[0], 1e-3]; } /* mJ is not MJ */
      /* the word nearest to the number says what it is: "a height of 5 m", "5 m high" */
      var a = s.slice(0, m.index).split(/[.,;?](?!\d)|\band\b/).pop().slice(-46), b = s.slice(m.index + m[0].length).split(/[.,;?](?!\d)|\band\b|\d/)[0].slice(0, 24), best = null;
      TAGS.forEach(function (t) { var i = -1, q, r = new RegExp(t[1].source, 'g'); while ((q = r.exec(a))) i = q.index + q[0].length; if (i >= 0 && (!best || a.length - i < best[0])) best = [a.length - i, t[0]]; q = b.match(t[1]); if (q && (!best || q.index + 1 < best[0])) best = [q.index + 1, t[0]]; });
      o.push({ u: u[0], v: Number((v * u[1]).toPrecision(12)), tag: best && best[1], raw: m[0].trim(), at: m.index, end: m.index + m[0].length, said: u[1] !== 1 ? word.replace(/\s+/g, ' ') + ' = ' + num(Number((v * u[1]).toPrecision(12))) + ' ' + u[0] : '' });
    }
    return o;
  }
  /* What can be asked for: the words, the unit, and which letters of the formulas fit. */
  var WANT = [
    [/kinetic energy/, 'J', /kinetic/], [/(?:gravitational )?potential energy|\bgpe\b/, 'J', /^energy$/, ['gravity']], [/(?:elastic|strain) (?:potential )?energy|energy stored/, 'J', /energy/, ['elastic', 'evq']], [/useful energy/, 'J', /useful/], [/useful power|power output/, 'W', /useful|power/], [/work(?: done)?\b/, 'J', /work/], [/specific heat capacity/, 'J/kg \u00b0C', /./], [/(?:specific )?latent heat/, 'J/kg', /./], [/energy|\bheat\b/, 'J', /energy|work/],
    [/efficiency|efficient/, '%', /efficiency/], [/power/, 'W', /power/], [/potential difference|voltage|\bp\.?d\b|\bemf\b/, 'V', /voltage/], [/resistivity/, '\u03a9 m', /./], [/resistance/, '\u03a9', /./], [/current/, 'A', /./], [/charge/, 'C', /./], [/spring constant|stiffness/, 'N/m', /./], [/extension|stretch/, 'm', /extension/], [/wavelength/, 'm', /wavelength/], [/how high|height/, 'm', /height/], [/how deep|depth/, 'm', /depth/], [/how far|distance|displacement/, 'm', /distance/], [/radius/, 'm', /radius/], [/length/, 'm', /length/],
    [/frequency/, 'Hz', /./], [/time period|\bperiod\b/, 's', /period/], [/how long|time/, 's', /^time/], [/how fast|speed|velocity/, 'm/s', /speed/], [/acceleration|deceleration/, 'm/s\u00b2', /acceleration/], [/momentum/, 'kg m/s', /./], [/impulse/, 'N s', /./], [/moment\b|torque|turning effect/, 'N m', /./], [/weight/, 'N', /weight/], [/force|tension|thrust/, 'N', /^force/], [/mass/, 'kg', /^mass/], [/density/, 'kg/m\u00b3', /./], [/volume/, 'm\u00b3', /./], [/pressure/, 'Pa', /./], [/area/, 'm\u00b2', /./], [/temperature (?:change|rise|increase)|(?:change|rise|increase) in temperature/, '\u00b0C', /./]
  ];
  function wants(s) {
    var o = []; asks(s).forEach(function (t) { t.split(/\band (?=(?:the|its|their|also|hence|then|how|what)\b)|\([a-e]\)|\b[b-e]\)/).forEach(function (part, i) {
      var best = null; if (i && /\d/.test(part)) return; WANT.forEach(function (w) { var m = part.match(w[0]); if (m && (!best || m.index < best.i)) best = { i: m.index, w: w, t: part }; }); if (best && o.every(function (q) { return q.w !== best.w; })) o.push(best);
    }); }); return o;
  }
  var GATE = { einstein: /nuclear|speed of light|einstein|mass defect|mass (?:is )?(?:converted|lost)/, gravforce: /planet|gravitational (?:force|attraction)|satellite/, photon: /photon|planck/, latent: /melt|boil|latent|evaporat|steam|vapo|condens|freez/, heat: /heat|temperature|warm|cool|boil/, elastic: /spring|elastic|exten|stretch|compress/, hooke: /spring|elastic|exten|stretch|compress/, centri: /circ|centripetal/, depth: /liquid|water|depth|deep|\bsea\b|oil|diver/, moment: /moment|pivot|lever|turning|torque|spanner|hinge|seesaw/, resist: /resistivity/, impulse: /impulse|momentum|collision|collide|\bhit|kick|impact/, eff: /efficien/, effp: /efficien/, wire: /magnet/, transf: /transformer/, freq: /period|frequency|one wave|vibrat|oscill/, accel: /$^/, boyle: /$^/, charles: /$^/, gaylus: /$^/ };
  var FALL = /weigh|gravity|gravitational|height|high|lift|rais|climb|fall|drop|vertical|upstairs|crane|hoist|depth|deep|on the (?:ground|floor|table)/, SAY = { height: 'distance', distance: 'height', length: 'distance' };
  function rules(s) { return F.LIST.filter(function (c) { return c.rule && c.tab === 'Physics' && (!GATE[c.id] || GATE[c.id].test(s)); }).map(function (c) { return c.rule; }); }
  /* How well a number from the question fits a letter: 0 exactly, more is worse, null not at all. */
  function fit(g, w) {
    if (g.u !== w.unit) return null; var l = w.label.toLowerCase(), L = TAGS.map(function (t) { return t[0]; }).filter(function (t) { return l.indexOf(t) >= 0; })[0];
    if (g.made) return g.made === l ? 0 : /useful|total|kinetic/.test(l + ' ' + g.made) ? (/^energy|work/.test(l) || /kinetic/.test(l) && /energy|work/.test(g.made) ? 0.6 : null) : 0.6;
    if (L && g.tag === L) return 0; if (g.u === 'V' && (L === 'primary' && g.tag === 'total' || L === 'secondary' && g.tag === 'useful')) return 0; if (/primary|secondary|period/.test(L || '')) return null; if (/useful|total/.test(L || '')) return g.tag === 'useful' || g.tag === 'total' ? null : 0.6; if (/kinetic/.test(g.tag || '') !== /kinetic/.test(L || '') && g.u === 'J') return /kinetic/.test(L || '') ? 0.9 : 0.6;
    if (!L) return g.tag && g.u === 'm' ? 0.4 : 0.2; if (!g.tag || !/^(height|extension|wavelength|depth|radius|length|distance|weight)$/.test(g.tag)) return 0.5; return SAY[g.tag] === L || SAY[L] === g.tag ? 0.5 : g.u === 'N' ? 0.6 : null;
  }
  function ready(r, miss, G, s) {
    /* every way to give the other letters a number */
    var L = [r.top].concat(r.v.map(function (v) { return v[0]; })).filter(function (l) { return l !== miss; }), out = [];
    (function next(i, used, val, bad) {
      if (i === L.length) { if (used.length) out.push({ r: r, miss: miss, used: used, val: val, bad: bad }); return; }
      var w = r.w[L[i]], some = false; G.forEach(function (g) { if (used.indexOf(g) >= 0) return; var f = fit(g, w); if (f === null) return; some = true; var v = Object.assign({}, val); v[L[i]] = g.v; next(i + 1, used.concat(g), v, bad + f); });
      if (some || !w.start) return; if (L[i] === 'g' && !FALL.test(s)) return; if (L[i] === 'c' && w.start === '4200' && !/water/.test(s)) return; var v2 = Object.assign({}, val); v2[L[i]] = Number(w.start); next(i + 1, used, v2, bad + 0.1);
    })(0, [], {}, 0); return out;
  }
  function finish(way, G) {
    var used = way.used, left = G.filter(function (g) { return used.indexOf(g) < 0 && !g.made && !g.old; }), bad = way.bad;
    /* a number left over with the same unit as one that was used, or an angle, means the sum was not understood */
    if (left.some(function (g) { return g.u === '\u00b0' || g.u === '%' || used.some(function (u) { return u.u === g.u; }); })) return null; return bad + 2 * left.length;
  }
  function run(way) { try { var l = F.by(way.r.id).work(way.val); return isFinite(l.value) && !(/^effp?$/.test(way.r.id) && way.miss === 'e' && l.value > 100) ? l : null; } catch (e) { return null; } }
  function physics(s, G, want) {
    var R = rules(s), w = want.w, found = [];
    function goals(r) { return [r.top].concat(r.v.map(function (v) { return v[0]; })).filter(function (l) { return r.w[l].unit === w[1] && w[2].test(r.w[l].label.toLowerCase()) && (!w[3] || w[3].indexOf(r.id) >= 0); }); }
    R.forEach(function (r) { goals(r).forEach(function (l) { ready(r, l, G, s).forEach(function (k) { var b = finish(k, G), a = b === null ? null : run(k); if (a) found.push({ bad: b, v: a.value, used: k.used, lines: a, label: r.w[l].label, u: w[1] }); }); }); });
    if (!found.length || Math.min.apply(null, found.map(function (f) { return f.bad; })) >= 2) R.forEach(function (r1) { [r1.top].concat(r1.v.map(function (v) { return v[0]; })).forEach(function (l1) { if (r1.w[l1].start) return; ready(r1, l1, G, s).forEach(function (k1) {
      var a1 = run(k1); if (!a1) return; var g = { u: r1.w[l1].unit, v: a1.value, made: r1.w[l1].label.toLowerCase() }; if (G.some(function (q) { return q.u === g.u; }) && g.u !== 'J') return;
      R.forEach(function (r2) { if (r2 === r1) return; goals(r2).forEach(function (l) { ready(r2, l, G.concat(g), s).forEach(function (k2) { if (k2.used.indexOf(g) < 0) return; var b = finish({ used: k1.used.concat(k2.used), bad: k1.bad + k2.bad + 0.5 }, G), a = b === null ? null : run(k2); if (a) found.push({ bad: b, v: a.value, used: k1.used.concat(k2.used), lines: a1.concat(a), label: r2.w[l].label, u: w[1] }); }); }); });
    }); }); });
    return choose(found);
  }
  function choose(found) {
    if (!found.length) return null; found.sort(function (a, b) { return a.bad - b.bad; }); var f = found[0]; if (f.bad >= 4) return null;
    return found.some(function (g) { return g.bad < f.bad + 0.35 && Math.abs(g.v - f.v) > 1e-3 * Math.abs(f.v); }) ? null : f;
  }
  /* Steady acceleration: from rest, to a stop, dropped, thrown up. */
  function motion(s, G) {
    if (!/accelerat|decelerat|\brest\b|brak|\bstops?\b|dropped|thrown|falls|slows|\bhalt\b|speeds? up|from \S+ (?:m\/s )?to/.test(s)) return null;
    var v = {}, V = G.filter(function (g) { return g.u === 'm/s'; }), a = G.filter(function (g) { return g.u === 'm/s\u00b2'; }), t = G.filter(function (g) { return g.u === 's'; }), d = G.filter(function (g) { return g.u === 'm'; }), notes = [], m; if (a.length > 1 || t.length > 1 || d.length > 1 || V.length > 2) return null;
    if (/from rest|at rest|starts? from rest|stationary|initially still|standing start|is dropped|dropped from|falls from/.test(s)) { v.u = 0; notes.push('Starts at rest, so u = 0'); } if (/to rest|(?:comes?|came|brought) to (?:a )?(?:stop|halt|rest)|\bstops\b|to a stop|to stop/.test(s)) { v.v = 0; notes.push('Ends at rest, so v = 0'); }
    if ((m = s.match(new RegExp('from (' + N + ')\\s*(?:m/s|km/h)?\\s*to (' + N + ')\\s*(m/s|km/h)(?![\u00b2^2])')))) { var k = m[3] === 'km/h' ? 1 / 3.6 : 1; v.u = Number((m[1] * k).toPrecision(12)); v.v = Number((m[2] * k).toPrecision(12)); }
    else V.forEach(function (g) { var b = s.slice(Math.max(0, g.at - 34), g.at); if (/final|reach|to (?:a (?:speed|velocity) of )?$|after|until/.test(b) && v.v === undefined) v.v = g.v; else if (v.u === undefined) v.u = g.v; else if (v.v === undefined) v.v = g.v; else v.bad = 1; }); if (v.bad) return null;
    if (a.length) v.a = /decelerat|slows|brak|retard/.test(s) ? -Math.abs(a[0].v) : a[0].v; else if (/dropped|\bfalls\b|thrown/.test(s) && !/air resistance is/.test(s)) { var g0 = (G.filter(function (g) { return g.u === 'N/kg'; })[0] || { v: 9.8 }).v; v.a = /thrown (?:vertically )?up|upwards/.test(s) ? -g0 : g0; notes.push(v.a < 0 ? 'Going up, gravity slows it: a = \u2212' + num(g0) : 'Falling, so a = ' + num(g0)); if (/maximum height|greatest height|highest/.test(s)) { v.v = 0; notes.push('At the top v = 0'); } }
    if (/thrown/.test(s) && v.a < 0 && d.length) return null; if (t.length) v.t = t[0].v; if (d.length) v.s = d[0].v; var n = Object.keys(v).length; if (n !== 3) return null; try { var L = F.by('suvat').work(v); return { v: L.value, given: v, lines: notes.concat(L) }; } catch (e) { return null; }
  }
  var MOVE = [[/how high|height|how far|distance|displacement/, 's', 'Distance', 'm'], [/initial (?:speed|velocity)|starting speed/, 'u', 'Starting speed', 'm/s'], [/how fast|speed|velocity/, 'v', 'Final speed', 'm/s'], [/acceleration|deceleration/, 'a', 'Acceleration', 'm/s\u00b2'], [/how long|time/, 't', 'Time', 's']];
  /* Resistors joined together count as one. */
  function joined(s, G) {
    if (!/\bseries\b|\bparallel\b/.test(s)) return { G: G, lines: [] }; if (/\bseries\b/.test(s) && /\bparallel\b/.test(s)) return null; var R = G.filter(function (g) { return g.u === '\u03a9'; }), par = /parallel/.test(s), t; if (R.length < 2 || /each|identical|across the \d|through the \d|in the \d/.test(s)) return null;
    t = R.reduce(function (a, r) { return a + (par ? 1 / r.v : r.v); }, 0); if (par) t = 1 / t; return { G: G.filter(function (g) { return R.indexOf(g) < 0; }).concat({ u: '\u03a9', v: Number(t.toPrecision(12)), all: true }), total: t, lines: par ? ['In parallel:  1/R = ' + R.map(function (r) { return '1/' + num(r.v); }).join(' + '), 'R ' + eq(t) + ' \u03a9'] : ['In series:  R = ' + R.map(function (r) { return num(r.v); }).join(' + '), 'R ' + eq(t) + ' \u03a9'] };
  }
  /* More is going on than one formula at a time: a second force, an angle, a loss. */
  var HARD = /tension|friction|\bslopes?\b|inclin|air resistance|resistive|\bdrag\b|thrust|upthrust|internal resistance|\bwast|\blos(?:t|es)\b|\bhalf\b|\btwice\b|\bdoubles?\b|\btimes (?:as|more)\b|\bat an angle\b|(?:thrown|projected|fired|kicked) horizontally|horizontally (?:thrown|projected|fired)|(?:cable|rope|lift|rocket)\b.*accelerat|(?:lamp|bulb|resistor) (?:and|with) (?:a|an|the) (?:lamp|bulb|resistor)/;
  function science(s, said) {
    if (HARD.test(s.replace(/frictionless|no friction|without friction|(?:ignor\w*|neglect\w*|no) (?:any |the )?(?:air resistance|friction)/g, ''))) return null;
    var W = wants(s); if (!W.length || /\beach\b|identical|respectively|\bper (?:day|week|unit|litre|minute|km)\b|\bratio\b|percentage/.test(s)) return null;
    var G = givens(s, said), L = [], done = 0, m; if (!G.length) return null;
    /* every number must have a unit we know */
    var bare = s, z = G.slice().sort(function (a, b) { return b.at - a.at; }); z.forEach(function (g) { bare = bare.slice(0, g.at) + ' # ' + bare.slice(g.end); }); bare = bare.replace(/from \d+(?:\.\d+)? to #/g, 'from # to #').replace(/\bg\s*=\s*\d+(?:\.\d+)?/g, function (t) { G.push({ u: 'N/kg', v: Number(t.replace(/[^\d.]/g, '')), said: '' }); return ''; }).replace(/\d+\s*(?:d\.?p|decimal places?|significant figures?|s\.?f)/g, ''); if (/\d/.test(bare)) return null;
    var grav = G.filter(function (g) { return g.u === 'm/s\u00b2' && /gravity|free fall|\bg =/.test(s.slice(Math.max(0, g.at - 40), g.at)); }); grav.forEach(function (g) { g.u = 'N/kg'; });
    /* a change of temperature */
    if ((m = s.match(new RegExp('from (' + N + ')\\s*(?:\u00b0\\s*c|degrees celsius)?\\s*to (' + N + ')\\s*(?:\u00b0\\s*c|degrees celsius)')))) { G = G.filter(function (g) { return g.u !== '\u00b0C'; }); var dt = Math.abs(m[2] - m[1]); G.push({ u: '\u00b0C', v: dt }); L.push('Temperature change = ' + (Number(m[1]) < Number(m[2]) ? num(+m[2]) + ' \u2212 ' + num(+m[1]) : num(+m[1]) + ' \u2212 ' + num(+m[2])) + ' = ' + num(dt) + ' \u00b0C'); }
    G.forEach(function (g) { if (g.said) L.push(g.said); });
    if (/echo/.test(s)) { var ev = G.filter(function (g) { return g.u === 'm/s'; }), et = G.filter(function (g) { return g.u === 's'; }); if (W.length > 1 || W[0].w[1] !== 'm' || ev.length !== 1 || et.length !== 1 || G.length !== 2) return null; return { lines: L.concat('There and back = speed' + X + 'time', '= ' + num(ev[0].v) + X + num(et[0].v) + ' ' + eq(ev[0].v * et[0].v) + ' m', 'One way = ' + num(ev[0].v * et[0].v) + D + '2 ' + eq(ev[0].v * et[0].v / 2) + ' m') }; }
    var J = joined(s, G); if (!J) return null; G = J.G; L = L.concat(J.lines); var move = motion(s, G), first = L.length;
    W.forEach(function (w) {
      var k = MOVE.filter(function (k) { return k[3] === w.w[1] && k[0].test(w.t); })[0], r;
      if (/\d/.test(w.t) && /(?:across|through|in) the (?:\d|#)/.test(w.t)) return;
      if (J.total && w.w[1] === '\u03a9' && !G.some(function (g) { return g.u === 'V' || g.u === 'A'; })) { done++; return; }
      if (move && k && (move.given[k[1]] === undefined)) { if (!move.said) { L = L.concat(move.lines); move.said = 1; } L.push(k[2] + ' ' + eq(move.v[k[1]]) + ' ' + k[3]); done++; G.push({ u: k[3], v: move.v[k[1]], made: k[2].toLowerCase() }); return; }
      r = physics(s, G, w);
      if (!r && move) { var H = G.filter(function (g) { return !/^(m\/s|m\/s\u00b2|s|m)$/.test(g.u); }), had = {}; [['a', 'm/s\u00b2', 'acceleration'], ['s', 'm', 'distance'], ['t', 's', 'time']].forEach(function (q) { had[q[0]] = { u: q[1], v: Math.abs(move.v[q[0]]), made: q[2] }; }); r = physics(s.replace(/height|high|lift|fall|drop|deep/g, ''), H.concat(had.a), w); if (r && !move.said) { L = L.concat(move.lines); move.said = 1; } }
      if (!r) return; done++; if (L.length > first) L.push(''); L = L.concat(r.lines); if (r.u === 'm/s' && /\bkm\b|kilomet|km\/h/.test(s)) L.push('= ' + num(r.v * 3.6) + ' km/h'); r.used.forEach(function (g) { g.old = 1; }); G.push({ u: r.u, v: r.v, made: r.label.toLowerCase() });
    });
    return done === W.length ? { lines: L.filter(function (l, i) { return l || i; }) } : null;
  }

  /* ---------- everyday sums ---------- */
  function money(s) {
    var m, a = s.match(/(?:\bon|deposits?|invests?|invested|saves?|borrows?|lent|loan of|principal(?: of| is|=)*|of)\s*(?:kes|ksh|kshs?\.?|sh\.?|\$|\u00a3|\u20ac)?\s*(\d+(?:\.\d+)?)(?!\s*(?:%|years?|per ?cent))/), r = s.match(/(\d+(?:\.\d+)?)\s*(?:%|per ?cent)/), t = s.match(/(\d+(?:\.\d+)?)\s*years?/), n = (s.match(/\d+(?:\.\d+)?/g) || []).length;
    if (/interest/.test(s) && a && r && t && n === 3) { if (/quarterly|monthly|half[- ]yearly|semi-?annual|daily/.test(s)) return null; if (/compound/.test(s)) return { lines: F.by('compound').work({ p: +a[1], r: +r[1], t: +t[1] }) }; if (/simple/.test(s)) { var L = F.by('simple').work({ P: +a[1], r: +r[1], t: +t[1] }); if (/total|amount (?:owed|after|at the end)|altogether/.test(target(s))) L.push('Total = ' + num(+a[1]) + ' + ' + num(L.value) + ' = ' + num(+a[1] + L.value)); return { lines: L }; } return null; }
    if ((m = s.match(/(\d+(?:\.\d+)?)\s*(?:%|per ?cent) of (?:kes|ksh|\$|\u00a3)?\s*(\d+(?:\.\d+)?)/)) && n === 2) return { lines: F.by('percent').work({ P: +m[1], W: +m[2] }) };
    if ((m = s.match(/(increase|decrease|reduce)d? (?:kes|ksh|\$|\u00a3)?\s*(\d+(?:\.\d+)?)\s*(?:\w+\s)?by (\d+(?:\.\d+)?)\s*(?:%|per ?cent)/)) && n === 2) { var up1 = m[1] === 'increase', k = +m[3] / 100, mu = up1 ? 1 + k : 1 - k; return { lines: ['Percentage ' + (up1 ? 'increase' : 'decrease'), 'Multiplier = 1 ' + (up1 ? '+ ' : '\u2212 ') + num(+m[3]) + D + '100 = ' + num(mu), num(+m[2]) + X + num(mu), eq(m[2] * mu)] }; }
    if ((m = s.match(/(?:share|divide|split) (?:kes|ksh|\$|\u00a3)?\s*(\d+(?:\.\d+)?)[^\d]*?ratio (?:of )?(\d+)\s*:\s*(\d+)(?:\s*:\s*(\d+))?/)) && n === (m[4] ? 4 : 3)) { var p = [+m[2], +m[3]].concat(m[4] ? +m[4] : []), sum = p.reduce(function (x, y) { return x + y; }, 0); if (!sum) return null; return { lines: ['Parts = ' + p.join(' + ') + ' = ' + sum, 'One part = ' + num(+m[1]) + D + sum + ' ' + eq(m[1] / sum)].concat(p.map(function (q) { return q + X + num(m[1] / sum) + ' ' + eq(q * m[1] / sum); })) }; }
    return null;
  }
  function profit(s) {
    var b = s.match(/(?:buys?|bought|costs?|cost price)\b[^\d%]*?(\d+(?:\.\d+)?)/), a = s.match(/(?:sells?|sold|selling price)\b[^\d%]*?(\d+(?:\.\d+)?)/), n = (s.match(/\d+(?:\.\d+)?/g) || []).length; if (!b || !a || n !== 2 || !/profit|loss/.test(target(s)) || !+b[1] || /each|dozen|per /.test(s)) return null;
    var c = +b[1], d = +a[1] - c, w = d < 0 ? 'Loss' : 'Profit', L = [w + ' = ' + (d < 0 ? num(c) + ' \u2212 ' + num(+a[1]) : num(+a[1]) + ' \u2212 ' + num(c)) + ' = ' + num(Math.abs(d))]; if (/per ?cent|%/.test(s)) L.push('Percentage = ' + num(Math.abs(d)) + D + num(c) + X + '100 ' + eq(Math.abs(d) / c * 100) + '%'); return { lines: L };
  }
  function ladder(s) { var a = s.match(new RegExp('(?:ladder (?:of length |is |which is |that is )?(' + N + ')\\s*m|(' + N + ')\\s*m (?:long )?ladder)')), b = s.match(new RegExp('(' + N + ')\\s*(?:m|metres?) (?:away )?from (?:the|a) (?:foot |base |bottom )?(?:of )?(?:the )?wall')); if (!a || !b || (s.match(/\d+(?:\.\d+)?/g) || []).length !== 2 || !/how high|height|how far up/.test(target(s))) return null; return { lines: ['The ladder, wall and ground make a right-angled triangle'].concat(F.by('pyth').work({ c: +(a[1] || a[2]), a: +b[1] })) }; }
  /* The line that answers the question goes last, where the eye looks for it. */
  function answerLast(L, rx) { var i = L.findIndex(function (l) { return rx.test(l); }); return i < 0 ? L : L.filter(function (_, k) { return k !== i; }).concat(L[i]); }
  function lists(s) {
    var l = s.match(/(-?\d+(?:\.\d+)?(?:\s*(?:,|and|, and|\s)\s*-?\d+(?:\.\d+)?)+)/), t = target(s) || s, c; if (!l || (s.replace(l[0], '').match(/\d/))) return null; var n = l[1].match(/-?\d+(?:\.\d+)?/g);
    c = /\bh\.?c\.?f\b|highest common|\bl\.?c\.?m\b|lowest common|least common|greatest common/.test(s) ? 'hcf' : /nth term|sequence/.test(s) && n.length > 2 ? 'nth' : /\bmean\b|median|\bmode\b|\brange\b|average|standard deviation/.test(t) && n.length > 2 && !/\d\s*(?:m|km|kg|s|cm|v|a|n|j)\b/.test(s) ? 'stats' : ''; if (!c) return null;
    var ask = c === 'stats' && [[/\bmean\b|average/, /./], [/median/, /^Median/], [/\bmode\b/, /^Mode/], [/\brange\b/, /^Range/], [/standard/, /^Standard/]].filter(function (k) { return k[0].test(t); });
    try { var o = F.by(c).work({ l: n.join(', ') }); if (ask && ask.length === 1) o = ask[0][1].source === '.' ? o.slice(0, n.length > 14 ? 2 : 3) : answerLast(o, ask[0][1]); return { lines: o.filter(Boolean) }; } catch (e) { return null; }
  }
  /* "The sum of two numbers is 20 and their difference is 4" */
  function pair(s) {
    var m = s.match(/sum of two numbers is (\d+(?:\.\d+)?)/), d = s.match(/difference (?:is|of|between them is) (\d+(?:\.\d+)?)/), p = s.match(/product (?:is|of|of them is) (\d+(?:\.\d+)?)/); if (!m || !d === !p || (s.match(/\d+(?:\.\d+)?/g) || []).length !== 2) return null;
    var E = d ? 'x + y = ' + m[1] + '; x - y = ' + d[1] : 'x + y = ' + m[1] + '; x*y = ' + p[1]; try { return { graph: E, lines: ['Call the numbers x and y'].concat(M.working(E), M.solve(M.curves(E)).pts.length ? 'The numbers are ' + M.solve(M.curves(E)).pts[0].map(fmt).join(' and ') : []) }; } catch (e) { return null; }
  }

  function answer(q) {
    if (typeof q === 'string') q = M.split(q)[0]; if (!q) return null;
    var t = unmarked(plain(q.text)).replace(/^\s*\(?[a-h]\)\s+/i, ''), s = t.toLowerCase().replace(/\u2126|\u03c9/g, '\u03a9').replace(/\u00ba/g, '\u00b0'), r = null;
    if (q.eqs && q.eqs.length) { if (/=[^;,.=]*[+\-]\s*[a-dkm]\b|=\s*[a-dkm]x/.test(s)) throw new Error('That has another unknown letter in it, so I cannot work it out yet. Give the letter a number.'); return curves(q, s); }
    if (/[a-z]\s*\(\s*x\s*\)\s*=|\by\s*=/.test(s)) return null;
    [straight, pair, money, profit, ladder, lists, shapes, science].some(function (f) { try { r = f(s, t); } catch (e) { r = null; } return !!(r && r.lines); });
    if (r && r.figure) { try { r.lines = r.lines.concat(M.facts(M.command(r.figure, { c: '#263331', w: 4, x: 0, y: 0 }))); if (!/^frustum/.test(r.figure) && /^(volume|area|circumference|perimeter)$/.test(r.want)) r.lines = answerLast(r.lines, new RegExp('^' + r.want, 'i')); } catch (e) { return null; } }
    return r;
  }
  function read(text) { return M.split(text).map(function (q) { var o = { n: q.n, text: q.text, eqs: q.eqs, ans: null }; try { o.ans = answer(q); } catch (e) { o.err = e.message; o.eqs = []; } return o; }); }
  function wordy(text) { var t = plain(text).toLowerCase(), w = (t.match(/[a-z']{2,}/g) || []).length; ASK.lastIndex = 0; return w > 3 || (ASK.test(t) && w > 1) || /^(solve|differentiate|integrate|share|increase|decrease)\b/.test(t); }
  return { read: read, answer: answer, wordy: wordy, givens: givens };
})();
if (typeof module !== 'undefined') module.exports = IBoardWords;
