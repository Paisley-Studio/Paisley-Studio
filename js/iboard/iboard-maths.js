/* Paisley iBoard: the maths. No page in it, so node can test it (functions/test/iboard-maths.test.js).

   Figures live in a page's ink next to the pen strokes, each with a kind `k`, a colour `c` and a line width `w`:
     line     p [x1, y1, x2, y2]
     ellipse  x, y, rx, ry            s [radius] once a size is given (circles)
     poly     p [x, y, ...], g        tri | rect | square | quad      s: the length written on each side
     box      x, y, z px per unit, d [length, width, height], a turn, e tilt        n: 1 once sizes are given
     graph    x, y, gw, gh, q the equation, v [xmin, xmax, ymin, ymax], m key points shown
     text     x, y, z letter size, t [lines]
     table    x, y, z, t [[x values], [y values]]
   `u` is the unit (cm, m...). Answers are always calculated here, never guessed. */
var IBoardMaths = (function () {
  'use strict';
  var PW = 1600, PH = 900, UNITS = 'mm|cm|km|m|in|ft';

  /* ---------- numbers ---------- */
  function tidyNum(n) { var r = Math.round(n * 1e9) / 1e9; return r === 0 ? 0 : r; }
  function exact(n, dp) { return Math.abs(n - Number(n.toFixed(dp))) < 1e-9; }
  /* Up to 3 decimals, with a true minus sign. */
  function fmt(n) { n = tidyNum(n); var t = String(Number(n.toFixed(3))); if (Number(t) === 0) t = '0'; return t.replace('-', '\u2212'); }
  function br(n) { return n < 0 ? '(' + fmt(n) + ')' : fmt(n); }
  function eqs(n) { return (exact(n, 3) ? '= ' : '\u2248 ') + fmt(n); }

  /* ---------- equations: "y = x^2 - 2x - 3", "2x + 1", "sin(x)", "x² = 4" ----------
     parse() -> { f: x => y, p: [c, b, a...] or null, trig, text }  or throws an Error written for the teacher. */
  var FN = { sin: function (v) { return Math.sin(v * Math.PI / 180); }, cos: function (v) { return Math.cos(v * Math.PI / 180); }, tan: function (v) { return Math.abs(Math.cos(v * Math.PI / 180)) < 1e-9 ? NaN : Math.tan(v * Math.PI / 180); }, sqrt: Math.sqrt, abs: Math.abs, ln: Math.log, log: Math.log10 };
  function clean(s) { return String(s || '').toLowerCase().replace(/[\u2212\u2013\u2014]/g, '-').replace(/[\u00d7\u00b7]/g, '*').replace(/\u00f7/g, '/').replace(/\u00b2/g, '^2').replace(/\u00b3/g, '^3').replace(/\u221a/g, 'sqrt').replace(/\u03c0/g, 'pi').replace(/\*\*/g, '^'); }
  function konst(v) { return { f: function () { return v; }, p: [v] }; }
  function trim(p) { p = p.map(tidyNum); while (p.length > 1 && p[p.length - 1] === 0) p.pop(); return p; }
  function add(a, b, k) { return { f: function (x) { return a.f(x) + k * b.f(x); }, p: a.p && b.p ? trim(Array.from({ length: Math.max(a.p.length, b.p.length) }, function (_, i) { return (a.p[i] || 0) + k * (b.p[i] || 0); })) : null }; }
  function mul(a, b) {
    var p = null;
    if (a.p && b.p && a.p.length + b.p.length < 9) { p = Array(a.p.length + b.p.length - 1).fill(0); a.p.forEach(function (u, i) { b.p.forEach(function (v, j) { p[i + j] += u * v; }); }); p = trim(p); }
    return { f: function (x) { return a.f(x) * b.f(x); }, p: p };
  }
  function div(a, b) {
    if (b.p && b.p.length === 1) { if (!b.p[0]) throw new Error('You cannot divide by zero.'); return mul(a, konst(1 / b.p[0])); }
    return { f: function (x) { var d = b.f(x); return d === 0 ? NaN : a.f(x) / d; }, p: null };
  }
  function pow(a, b) {
    var n = b.p && b.p.length === 1 ? b.p[0] : null, r;
    if (n !== null && a.p && a.p.length === 1) { var v = Math.pow(a.p[0], n); if (!isFinite(v)) throw new Error('That power cannot be worked out.'); return konst(v); }
    if (n !== null && n >= 0 && n <= 6 && n === Math.floor(n) && a.p) { r = konst(1); for (var i = 0; i < n; i++) r = mul(r, a); if (r.p) return r; }
    return { f: function (x) { return Math.pow(a.f(x), b.f(x)); }, p: null };
  }
  function expr(src) {
    var t = [], m, rx = /\s*(\d+\.?\d*|\.\d+|sqrt|sin|cos|tan|abs|ln|log|pi|[xe]|[-+*\/^()])/gy, i = 0, trig = false;
    while (rx.lastIndex < src.length) { var at = rx.lastIndex; m = rx.exec(src); if (!m) { if (/^\s*$/.test(src.slice(at))) break; throw new Error('I cannot read \u201c' + src.slice(at).trim().slice(0, 12) + '\u201d. Try y = x^2 - 2x - 3.'); } t.push(m[1]); }
    if (!t.length) throw new Error('Type an equation, such as y = x^2 - 2x - 3.');
    function sum() { var a = term(); while (t[i] === '+' || t[i] === '-') { var o = t[i++]; a = add(a, term(), o === '+' ? 1 : -1); } return a; }
    function term() {
      var a = sign();
      for (;;) {
        if (t[i] === '*') { i++; a = mul(a, sign()); } else if (t[i] === '/') { i++; a = div(a, sign()); }
        else if (t[i] !== undefined && /^[\d.a-z(]/.test(t[i])) a = mul(a, power()); else return a;
      }
    }
    function sign() { if (t[i] === '-') { i++; return mul(konst(-1), sign()); } if (t[i] === '+') { i++; return sign(); } return power(); }
    function power() { var a = atom(); if (t[i] === '^') { i++; return pow(a, sign()); } return a; }
    function atom() {
      var k = t[i++];
      if (k === undefined) throw new Error('The equation stops too early.');
      if (/^[\d.]/.test(k)) return konst(Number(k));
      if (k === 'x') return { f: function (x) { return x; }, p: [0, 1] };
      if (k === 'pi') return konst(Math.PI);
      if (k === 'e') return konst(Math.E);
      if (k === '(') { var a = sum(); if (t[i++] !== ')') throw new Error('A bracket is not closed.'); return a; }
      if (FN[k]) { var fn = FN[k], arg = power(); if (/^(sin|cos|tan)$/.test(k)) trig = true; if (arg.p && arg.p.length === 1) return konst(fn(arg.p[0])); return { f: function (x) { return fn(arg.f(x)); }, p: null }; }
      throw new Error('I did not expect \u201c' + k + '\u201d there.');
    }
    var out = sum(); if (i < t.length) throw new Error(t[i] === ')' ? 'There is an extra closing bracket.' : 'I did not expect \u201c' + t[i] + '\u201d there.');
    if (out.p && !out.p.every(isFinite)) throw new Error('That cannot be worked out.');
    out.trig = trig; return out;
  }
  function parse(text) {
    var s = clean(text).trim(), side = s.split('='), r;
    if (s.length > 120) throw new Error('That equation is too long.');
    if (side.length > 2) throw new Error('Use one equals sign.');
    var isY = function (v) { return /^\s*(y|f\s*\(\s*x\s*\))\s*$/.test(v); };
    if (side.length === 1) r = expr(s);
    else if (isY(side[0])) r = expr(side[1]);
    else if (isY(side[1])) r = expr(side[0]);
    else { var a = expr(side[0]), b = expr(side[1]); r = add(a, b, -1); r.trig = a.trig || b.trig; }
    r.text = 'y = ' + (r.p ? polyText(r.p) : pretty(side.length === 1 ? s : isY(side[0]) ? side[1] : isY(side[1]) ? side[0] : side[0] + '-(' + side[1] + ')'));
    return r;
  }
  function pretty(s) { return s.trim().replace(/\s+/g, ' ').replace(/\^2(?!\d)/g, '\u00b2').replace(/\^3(?!\d)/g, '\u00b3').replace(/-/g, '\u2212').replace(/\*/g, '\u00d7').replace(/sqrt/g, '\u221a').replace(/pi/g, '\u03c0'); }
  var SUP = ['', '', '\u00b2', '\u00b3', '\u2074', '\u2075', '\u2076', '\u2077', '\u2078'];
  function polyText(p) {
    var out = '';
    for (var i = p.length - 1; i >= 0; i--) {
      if (!p[i] && !(p.length === 1)) continue;
      var v = Math.abs(p[i]), neg = p[i] < 0, body = (i && v === 1 ? '' : fmt(v)) + (i ? 'x' + SUP[i] : '');
      out += out ? (neg ? ' \u2212 ' : ' + ') + body : (neg ? '\u2212' : '') + body;
    }
    return out || '0';
  }

  /* Roots, turning point and crossing point of a straight line or a quadratic. */
  function key(p) {
    if (!p || p.length < 2 || p.length > 3) return null;
    var c = p[0], b = p[1], a = p[2] || 0;
    if (!a) return { roots: [tidyNum(-c / b)], cut: c };
    var D = tidyNum(b * b - 4 * a * c), s = Math.sqrt(Math.max(0, D)), vx = tidyNum(-b / (2 * a));
    return { D: D, roots: D < 0 ? [] : D === 0 ? [vx] : [tidyNum((-b - s) / (2 * a)), tidyNum((-b + s) / (2 * a))].sort(function (m, n) { return m - n; }), top: [vx, tidyNum(a * vx * vx + b * vx + c)], cut: c };
  }
  /* The working, line by line, as a teacher would write it. */
  function working(q) {
    var e = parse(q), p = e.p, k = key(p), out = [e.text];
    if (!k) return out;
    if (p.length === 2) return out.concat(['Gradient = ' + fmt(p[1]), 'Crosses the y axis at (0, ' + fmt(p[0]) + ')', 'When y = 0:  x ' + eqs(k.roots[0])]);
    var a = p[2], b = p[1], c = p[0], D = k.D;
    out.push('a = ' + fmt(a) + ',  b = ' + fmt(b) + ',  c = ' + fmt(c), 'b\u00b2 \u2212 4ac = ' + br(b) + '\u00b2 \u2212 4 \u00d7 ' + br(a) + ' \u00d7 ' + br(c) + ' ' + eqs(D));
    if (D < 0) out.push('This is less than 0, so there are no real roots');
    else {
      out.push('x = (\u2212b \u00b1 \u221a(b\u00b2 \u2212 4ac)) \u00f7 2a', 'x = (' + fmt(-b) + ' \u00b1 \u221a' + fmt(D) + ') \u00f7 ' + fmt(2 * a));
      if (D === 0) out.push('x ' + eqs(k.roots[0]) + '  (one repeated root)');
      else out.push('x ' + eqs(k.roots[0]) + '  or  x ' + eqs(k.roots[1]) + (exact(k.roots[0], 3) && exact(k.roots[1], 3) ? '' : '  (3 d.p.)'));
    }
    out.push('Turning point: (' + fmt(k.top[0]) + ', ' + fmt(k.top[1]) + '), a ' + (a > 0 ? 'minimum' : 'maximum'), 'Crosses the y axis at (0, ' + fmt(c) + ')');
    return out;
  }
  function step(range, want) { var r = range / want, m = Math.pow(10, Math.floor(Math.log10(r))), n = r / m; return tidyNum((n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * m); }
  /* A window that shows everything that matters: roots, turning point and the y axis when it is near. */
  function view(e) {
    var k = key(e.p), x0, x1, ys;
    if (e.p && e.p.length === 1) { var h = Math.max(5, Math.abs(e.p[0]) * 1.5); return [-10, 10, -h, h]; }
    if (k && k.top) {
      var half = k.roots.length === 2 ? (k.roots[1] - k.roots[0]) / 2 * 1.6 : Math.max(2, Math.sqrt(6 / Math.abs(e.p[2])));
      x0 = k.top[0] - half; x1 = k.top[0] + half;
      if (Math.abs(k.top[0]) < half * 4) { x0 = Math.min(x0, -half * 0.25); x1 = Math.max(x1, half * 0.25); }
      ys = [0, k.top[1], e.f(k.top[0] - half), e.f(k.top[0] + half)]; if (x0 <= 0 && x1 >= 0 && Math.abs(k.cut) < 3 * Math.max.apply(null, ys.map(Math.abs))) ys.push(k.cut);
    } else if (k) { var r = Math.max(5, Math.abs(k.roots[0]) * 1.4); r = Math.min(r, 1e6); x0 = -r; x1 = r; ys = [0, k.cut, e.f(x0), e.f(x1)]; }
    else {
      x0 = e.trig ? -360 : -10; x1 = -x0; var got = [];
      for (var i = 0; i <= 200; i++) { var y = e.f(x0 + (x1 - x0) * i / 200); if (isFinite(y)) got.push(y); }
      if (!got.length) return [x0, x1, -10, 10];
      got.sort(function (m, n) { return m - n; }); ys = [0, got[Math.floor(got.length * 0.06)], got[Math.floor(got.length * 0.94)]];
    }
    var lo = Math.min.apply(null, ys), hi = Math.max.apply(null, ys), pad = (hi - lo || 2) * 0.12, sx = step(x1 - x0, 8), sy = step(hi - lo + 2 * pad, 8);
    function out(v, s, up) { return tidyNum((up ? Math.ceil(v / s - 1e-9) : Math.floor(v / s + 1e-9)) * s); }
    if (e.trig) return [x0, x1, out(lo - pad, sy, 0), out(hi + pad, sy, 1)];
    return [out(x0, sx, 0), out(x1, sx, 1), out(lo - pad, sy, 0), out(hi + pad, sy, 1)];
  }
  /* Whole-number x values across the window with their y values, at most 11 columns. */
  function values(q, v) {
    var e = parse(q), s = e.trig ? Math.max(30, step(v[1] - v[0], 8)) : Math.max(1, step(v[1] - v[0], 10)), xs = [], ys = [];
    for (var x = Math.ceil(v[0] / s) * s; x <= v[1] + 1e-9 && xs.length < 11; x += s) { var y = e.f(x); xs.push(fmt(x)); ys.push(isFinite(y) ? fmt(y) : '\u2013'); }
    return [xs, ys];
  }
  /* Points a class worked out, "(-1, 0) (0, -3) (3, 0)": the one line or quadratic through all of them. */
  function through(text) {
    var pts = [], m, rx = /\(\s*(-?\d*\.?\d+)\s*,\s*(-?\d*\.?\d+)\s*\)/g, s = clean(text);
    while ((m = rx.exec(s))) pts.push([Number(m[1]), Number(m[2])]);
    if (pts.length < 2 || s.replace(rx, '').replace(/[\s,;]/g, '')) throw new Error('Type at least two points, like (-1, 0) (0, -3) (3, 0).');
    var xs = pts.map(function (p) { return p[0]; });
    if (xs.some(function (x, i) { return xs.indexOf(x) !== i; })) throw new Error('Two points have the same x value.');
    var fit = null;
    [2, 3].some(function (n) {
      if (pts.length < n) return false;
      var sum = konst(0);
      for (var i = 0; i < n; i++) { var t = konst(pts[i][1]); for (var j = 0; j < n; j++) if (j !== i) t = mul(t, { f: null, p: [-pts[j][0] / (pts[i][0] - pts[j][0]), 1 / (pts[i][0] - pts[j][0])] }); sum = { f: null, p: rawAdd(sum.p, t.p) }; }
      var p = trim(sum.p);
      if (pts.every(function (q) { var y = p.reduceRight(function (a, c) { return a * q[0] + c; }, 0); return Math.abs(y - q[1]) < 1e-6 * Math.max(1, Math.abs(q[1])); })) { fit = p; return true; }
      return false;
    });
    if (!fit) throw new Error('No straight line or quadratic goes through all of those points. Check the values.');
    return fit;
  }
  function rawAdd(a, b) { return Array.from({ length: Math.max(a.length, b.length) }, function (_, i) { return (a[i] || 0) + (b[i] || 0); }); }
  /* A polynomial as text that parse() reads back exactly. */
  function source(p) { return p.map(function (c, i) { return c ? '(' + c.toFixed(9).replace(/\.?0+$/, '') + ')' + (i ? '*x^' + i : '') : ''; }).filter(Boolean).reverse().join('+') || '0'; }
  function plainSource(p) { return polyText(p).replace(/\u2212/g, '-').replace(/[\u00b2-\u00b9\u2070-\u2079]/g, function (c) { return '^' + SUP.indexOf(c); }); }
  /* Short and readable when that loses nothing. */
  function write(p) { var s = plainSource(p); return parse(s).p.join() === trim(p).join() ? s : source(p); }

  /* ---------- sizes: "3 x 6 x 4 cm", "3 by 6", "5" ---------- */
  function sizes(text) {
    var s = clean(text).trim(), m = s.match(new RegExp('^([\\d.\\s,x*]|by|and)+?\\s*(' + UNITS + ')?$'));
    if (!m) return null;
    var body = m[2] ? s.slice(0, s.length - m[2].length) : s, n = body.split(/\s*(?:x|\*|by|and|,|\s)\s*/).filter(Boolean).map(Number);
    return n.length && n.every(function (v) { return v > 0 && v <= 1e6; }) ? { n: n, u: m[2] || '' } : null;
  }

  /* ---------- making figures ---------- */
  function spin(f, q) { /* a corner of the box, turned: [across, down, towards you] */
    var ca = Math.cos(f.a), sa = Math.sin(f.a), ce = Math.cos(f.e), se = Math.sin(f.e), x = q[0] * ca + q[2] * sa, z = -q[0] * sa + q[2] * ca;
    return [x, -(q[1] * ce - z * se), q[1] * se + z * ce];
  }
  function boxParts(f) {
    var h = [f.d[0] / 2, f.d[2] / 2, f.d[1] / 2], P = [], E = [], see = {};
    for (var i = 0; i < 8; i++) P.push(spin(f, [(i & 1 ? 1 : -1) * h[0], (i & 2 ? 1 : -1) * h[1], (i & 4 ? 1 : -1) * h[2]]));
    [0, 1, 2].forEach(function (ax) { [-1, 1].forEach(function (s) { var n = [0, 0, 0]; n[ax] = s; see[ax + ':' + s] = spin(f, n)[2] > 1e-6; }); });
    for (i = 0; i < 8; i++) [0, 1, 2].forEach(function (ax) {
      if (i & (1 << ax)) return;
      var faces = [0, 1, 2].filter(function (o) { return o !== ax; }).map(function (o) { return see[o + ':' + (i & (1 << o) ? 1 : -1)]; });
      E.push({ a: P[i], b: P[i | (1 << ax)], ax: ax, hidden: !faces[0] && !faces[1], rim: faces[0] !== faces[1] });
    });
    var F = []; /* the faces you can see */
    [0, 1, 2].forEach(function (ax) { [0, 1].forEach(function (s) { if (!see[ax + ':' + (s ? 1 : -1)]) return; var u = 1 << (ax + 1) % 3, v = 1 << (ax + 2) % 3, o = s << ax; F.push({ ax: ax, p: [P[o], P[o | u], P[o | u | v], P[o | v]] }); }); });
    return { P: P, E: E, F: F };
  }
  function boxSpan(f) { var P = boxParts(f).P, xs = P.map(function (p) { return p[0]; }), ys = P.map(function (p) { return p[1]; }); return [Math.max.apply(null, xs) - Math.min.apply(null, xs), Math.max.apply(null, ys) - Math.min.apply(null, ys)]; }
  function fitBox(f, w, h) { var s = boxSpan(f); f.z = Math.min(w / s[0], h / s[1]); return f; }
  function pen(o) { return { c: o.c, w: o.w }; }
  function make(kind, n, u, o) {
    var S = o.size || 360, f = pen(o), k;
    if (kind === 'box') return fitBox(Object.assign(f, { k: 'box', x: o.x, y: o.y, z: 1, d: n.slice(), a: 0.6, e: 0.38, n: 1, u: u }), S * 1.15, S);
    if (kind === 'circle') return Object.assign(f, { k: 'ellipse', x: o.x, y: o.y, rx: S / 2, ry: S / 2, s: [n[0]], u: u });
    if (kind === 'rect') { k = Math.min(S * 1.3 / n[0], S / n[1]); return Object.assign(f, { k: 'poly', g: n[0] === n[1] ? 'square' : 'rect', p: quad(o.x, o.y, n[0] * k, n[1] * k, 0), s: [n[0], n[1]], u: u }); }
    if (kind === 'tri') {
      var t = n.slice().sort(function (a, b) { return a - b; });
      if (t[0] + t[1] <= t[2] + 1e-9) throw new Error('No triangle has sides ' + n.map(fmt).join(', ') + '. The two short sides must add up to more than the longest.');
      var right = Math.abs(t[0] * t[0] + t[1] * t[1] - t[2] * t[2]) < 1e-6 * t[2] * t[2], base = right ? t[1] : t[2], left = t[0], last = right ? t[2] : t[1];
      var ax = (base * base + left * left - last * last) / (2 * base), ay = Math.sqrt(Math.max(0, left * left - ax * ax)); k = Math.min(S * 1.3 / base, S / ay);
      var ox = o.x - base * k / 2, oy = o.y + ay * k / 2;
      return Object.assign(f, { k: 'poly', g: 'tri', p: [ox, oy, ox + base * k, oy, ox + ax * k, oy - ay * k], s: [base, last, left], u: u });
    }
    throw new Error('Unknown figure.');
  }
  function graph(q, o) { var e = parse(q); return Object.assign(pen(o), { k: 'graph', x: o.x - 310, y: o.y - 250, gw: 620, gh: 500, q: String(q).trim(), v: view(e), m: 1 }); }
  function quad(cx, cy, w, h, t) { var c = Math.cos(t), s = Math.sin(t); return [[-1, 1], [1, 1], [1, -1], [-1, -1]].reduce(function (p, q) { var x = q[0] * w / 2, y = q[1] * h / 2; return p.concat(cx + x * c - y * s, cy + x * s + y * c); }, []); }
  var POINTS = /^\(\s*-?[\d.]+\s*,/;
  var NEED = 'A box needs three sizes, such as 3 x 6 x 4. A cube needs one.';
  /* One line of typing to a figure. Throws an Error that says what to type instead. */
  function command(text, o) {
    var s = clean(text).trim(), m = s.match(/^(cube|cuboid|box|square|rectangle|circle|triangle)\b[\s:]*(.*)$/), z;
    if (!s) throw new Error('Type sizes like 3 x 6 x 4, or an equation like y = x^2 - 2x - 3.');
    if (m) {
      z = sizes(m[2]); var w = m[1], n = z ? z.n : [], one = n.length === 1;
      if (w === 'circle') { if (!one) throw new Error('Type the radius, such as circle 5.'); return make('circle', n, z.u, o); }
      if (w === 'square') { if (!one && !(n.length === 2 && n[0] === n[1])) throw new Error('A square needs one size, such as square 4.'); return make('rect', [n[0], n[0]], z.u, o); }
      if (w === 'rectangle') { if (n.length !== 2) throw new Error('A rectangle needs two sizes, such as rectangle 3 x 6.'); return make('rect', n, z.u, o); }
      if (w === 'triangle') { if (n.length !== 3) throw new Error('Type the three sides, such as triangle 3 4 5.'); return make('tri', n, z.u, o); }
      if (one) return make('box', [n[0], n[0], n[0]], z.u, o);
      if (n.length !== 3) throw new Error(NEED);
      return make('box', n, z.u, o);
    }
    if (POINTS.test(s)) return graph(write(through(s)), o);
    z = /[*x]|by|,|\d\s+\d/.test(s) && !/x\s*(\^|$|[-+=])/.test(s) ? sizes(s) : null;
    if (z && z.n.length === 2) return make('rect', z.n, z.u, o);
    if (z && z.n.length === 3) return make('box', z.n, z.u, o);
    if (z) throw new Error('Type two sizes for a rectangle or three for a box, such as 3 x 6 x 4.');
    return graph(s, o);
  }
  /* The same figure with new sizes, about as big on the page as it was. */
  function resize(f, text) {
    if (f.k === 'graph') { var g = graph(POINTS.test(clean(text).trim()) ? write(through(text)) : text, { c: f.c, w: f.w, x: 0, y: 0 }); g.x = f.x; g.y = f.y; g.gw = f.gw; g.gh = f.gh; g.m = f.m; return g; }
    var z = sizes(text), b = bounds(f), o = { c: f.c, w: f.w, x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2, size: Math.max(120, b[3] - b[1], (b[2] - b[0]) / 1.3) }, n = z ? z.n : [], r;
    if (f.k === 'box') { if (n.length === 1) n = [n[0], n[0], n[0]]; if (n.length !== 3) throw new Error(NEED); r = make('box', n, z.u, o); r.a = f.a; r.e = f.e; return fitBox(r, o.size * 1.15, o.size); }
    if (f.k === 'ellipse') { if (n.length !== 1) throw new Error('Type the radius, such as 5 cm.'); return make('circle', n, z.u, o); }
    if (f.g === 'tri') { if (n.length !== 3) throw new Error('Type the three sides, such as 3 4 5.'); return make('tri', n, z.u, o); }
    if (n.length === 1) n = [n[0], n[0]];
    if (n.length !== 2) throw new Error('Type two sizes, such as 3 x 6.');
    return make('rect', n, z.u, o);
  }
  function sizeText(f) { if (f.k === 'graph') return f.q; var u = f.u ? ' ' + f.u : ''; if (f.k === 'box') return f.n ? f.d.join(' x ') + u : ''; if (!f.s) return ''; return (f.k === 'ellipse' ? String(f.s[0]) : f.g === 'tri' ? f.s.join(', ') : f.s.join(' x ')) + u; }
  function facts(f) {
    var u = f.u ? ' ' + f.u : '', u2 = u && u + '\u00b2', u3 = u && u + '\u00b3', X = ' \u00d7 ', s = f.s;
    if (f.k === 'box' && f.n) { var d = f.d, F = d.map(fmt), v = d[0] * d[1] * d[2], a = 2 * (d[0] * d[1] + d[0] * d[2] + d[1] * d[2]); return ['Volume = ' + F.join(X) + ' ' + eqs(v) + u3, 'Surface area = 2 \u00d7 (' + F[0] + X + F[1] + ' + ' + F[0] + X + F[2] + ' + ' + F[1] + X + F[2] + ') ' + eqs(a) + u2]; }
    if (!s) return [];
    if (f.k === 'ellipse') return ['Area = \u03c0' + X + fmt(s[0]) + '\u00b2 ' + eqs(Math.PI * s[0] * s[0]) + u2, 'Circumference = 2' + X + '\u03c0' + X + fmt(s[0]) + ' ' + eqs(2 * Math.PI * s[0]) + u];
    if (f.g === 'tri') {
      var P = s[0] + s[1] + s[2], h = P / 2, right = isRight(s), A = right ? s[0] * s[2] / 2 : Math.sqrt(h * (h - s[0]) * (h - s[1]) * (h - s[2]));
      return ['Perimeter = ' + s.map(fmt).join(' + ') + ' ' + eqs(P) + u, right ? 'Area = \u00bd' + X + fmt(s[0]) + X + fmt(s[2]) + ' ' + eqs(A) + u2 : 'Area ' + eqs(A) + u2];
    }
    return ['Area = ' + fmt(s[0]) + X + fmt(s[1]) + ' ' + eqs(s[0] * s[1]) + u2, 'Perimeter = 2' + X + '(' + fmt(s[0]) + ' + ' + fmt(s[1]) + ') ' + eqs(2 * (s[0] + s[1])) + u];
  }
  /* make() puts the right angle between the base and the left side. */
  function isRight(s) { return Math.abs(s[0] * s[0] + s[2] * s[2] - s[1] * s[1]) < 1e-6 * s[1] * s[1]; }

  /* ---------- where a figure is ---------- */
  function bounds(f) {
    var p = f.p, i, b;
    if (p) { b = [1e9, 1e9, -1e9, -1e9]; for (i = 0; i < p.length; i += 2) { b[0] = Math.min(b[0], p[i]); b[1] = Math.min(b[1], p[i + 1]); b[2] = Math.max(b[2], p[i]); b[3] = Math.max(b[3], p[i + 1]); } return b; }
    if (f.k === 'ellipse') return [f.x - f.rx, f.y - f.ry, f.x + f.rx, f.y + f.ry];
    if (f.k === 'box') { var s = boxSpan(f); return [f.x - s[0] * f.z / 2, f.y - s[1] * f.z / 2, f.x + s[0] * f.z / 2, f.y + s[1] * f.z / 2]; }
    if (f.k === 'graph') return [f.x, f.y, f.x + f.gw, f.y + f.gh];
    if (f.k === 'text') return [f.x, f.y, f.x + f.z * 0.56 * Math.max.apply(null, f.t.map(function (l) { return l.length; })), f.y + f.z * 1.5 * f.t.length];
    var c = cell(f); return [f.x, f.y, f.x + c[0] * (f.t[0].length + 1), f.y + c[1] * 2];
  }
  function cell(f) { return [f.z * Math.max(1.8, 0.8 + 0.6 * Math.max.apply(null, f.t[0].concat(f.t[1]).map(function (t) { return t.length; }))), f.z * 1.7]; }
  /* The lines a figure is made of, as strokes, for the eraser and for picking. Graphs, working and tables have none. */
  function outline(f) {
    var o = [], i;
    if (f.k === 'line') return [f.p];
    if (f.k === 'poly') return [f.p.concat(f.p[0], f.p[1])];
    if (f.k === 'ellipse') { for (i = 0; i <= 48; i++) o.push(f.x + f.rx * Math.cos(i / 48 * 2 * Math.PI), f.y + f.ry * Math.sin(i / 48 * 2 * Math.PI)); return [o]; }
    if (f.k === 'box') return boxParts(f).E.map(function (e) { return [f.x + e.a[0] * f.z, f.y + e.a[1] * f.z, f.x + e.b[0] * f.z, f.y + e.b[1] * f.z]; });
    return [];
  }
  function hits(f, x, y, r) { var b = bounds(f); return x >= b[0] - r && x <= b[2] + r && y >= b[1] - r && y <= b[3] + r; }
  function move(f, dx, dy) { var g = Object.assign({}, f); if (f.p) g.p = f.p.map(function (v, i) { return v + (i % 2 ? dy : dx); }); else { g.x += dx; g.y += dy; } return g; }
  /* Grown or shrunk from its top left corner. */
  function scale(f, kx, ky) {
    var b = bounds(f), k = Math.max(kx, ky), g = Object.assign({}, f), w = b[2] - b[0], h = b[3] - b[1];
    if (f.k === 'graph') { g.gw = Math.max(260, Math.min(PW, w * kx)); g.gh = Math.max(220, Math.min(PH, h * ky)); return g; }
    k = Math.max(k, 40 / Math.max(w, h)); k = Math.min(k, PW / Math.max(w, 1), 2 * PH / Math.max(h, 1));
    if (f.p) g.p = f.p.map(function (v, i) { return b[i % 2] + (v - b[i % 2]) * k; });
    else if (f.k === 'ellipse') { g.rx *= k; g.ry *= k; g.x = b[0] + g.rx; g.y = b[1] + g.ry; }
    else if (f.k === 'box') { g.z *= k; g.x = b[0] + w * k / 2; g.y = b[1] + h * k / 2; }
    else g.z = Math.max(14, Math.min(90, f.z * k));
    return g;
  }
  /* The first free place for something w x h: beside `near` if given, else the emptiest part of the page.
     -> [x, y, how much it covers] */
  function place(items, w, h, near) {
    var B = items.map(bounds), spots = [], best = null;
    if (near) { var n = bounds(near); spots.push([n[2] + 40, n[1]], [n[0] - w - 40, n[1]], [n[0], n[3] + 40], [n[0], n[1] - h - 40]); }
    for (var y = 60; y + h <= PH - 20; y += 60) for (var x = 60; x + w <= PW - 20; x += 80) spots.push([x, y]);
    spots.some(function (s, i) {
      if (s[0] < 10 || s[1] < 10 || s[0] + w > PW - 10 || s[1] + h > PH - 10) return false;
      var over = B.reduce(function (t, b) { return t + Math.max(0, Math.min(b[2] + 20, s[0] + w) - Math.max(b[0] - 20, s[0])) * Math.max(0, Math.min(b[3] + 20, s[1] + h) - Math.max(b[1] - 20, s[1])); }, 0);
      if (!best || over < best.over) best = { over: over, at: s.concat(over) };
      return over === 0;
    });
    return best ? best.at : [Math.max(10, (PW - w) / 2), Math.max(10, (PH - h) / 2), 1];
  }

  /* ---------- a rough drawing to a perfect figure ----------
     read([[x, y, x, y...], ...], pen) -> a figure, or null when it is not sure. It never guesses. */
  function dist(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1]); }
  function pairs(p) { var o = []; for (var i = 0; i < p.length; i += 2) o.push([p[i], p[i + 1]]); return o; }
  function off(p, a, b) { var l = dist(a, b); return l ? Math.abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])) / l : dist(p, a); }
  function corners(q, eps) {
    if (q.length < 3) return q.slice();
    var far = 0, at = 0; for (var i = 1; i < q.length - 1; i++) { var d = off(q[i], q[0], q[q.length - 1]); if (d > far) { far = d; at = i; } }
    return far <= eps ? [q[0], q[q.length - 1]] : corners(q.slice(0, at + 1), eps).slice(0, -1).concat(corners(q.slice(at), eps));
  }
  function size(q) { var b = bounds({ p: [].concat.apply([], q) }); return { b: b, w: b[2] - b[0], h: b[3] - b[1], D: Math.hypot(b[2] - b[0], b[3] - b[1]) }; }
  function flat(q) { return q.reduce(function (o, p) { return o.concat(p); }, []); }
  function along(q) { var l = 0; for (var i = 1; i < q.length; i++) l += dist(q[i - 1], q[i]); return l; }
  /* How far the pen meant to go: a shaky hand adds length of its own. */
  function meant(q) { return along(corners(q, Math.max(8, 0.02 * size(q).D))); }
  function toLine(q) {
    var a = q[0], b = q[q.length - 1], L = dist(a, b), len = meant(q);
    if (L < 40 || len > 1.15 * L || q.some(function (p) { return off(p, a, b) > 0.06 * L; })) return null;
    var t = Math.atan2(b[1] - a[1], b[0] - a[0]), r = Math.round(t / (Math.PI / 2)) * Math.PI / 2;
    if (Math.abs(t - r) < 0.09) { var m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], c = Math.cos(r) * L / 2, s = Math.sin(r) * L / 2; a = [m[0] - c, m[1] - s]; b = [m[0] + c, m[1] + s]; }
    return { k: 'line', p: flat([a, b]) };
  }
  function angle(a, v, b) { var t = Math.abs(Math.atan2(a[1] - v[1], a[0] - v[0]) - Math.atan2(b[1] - v[1], b[0] - v[0])); return t > Math.PI ? 2 * Math.PI - t : t; }
  function toClosed(q) {
    var z = size(q), len = meant(q), i;
    if (z.D < 50 || dist(q[0], q[q.length - 1]) > 0.22 * z.D || len < 1.7 * z.D || len > 4.2 * z.D) return null;
    /* even spacing, so a slow corner does not count for more */
    len = along(q);
    var even = [q[0]], gap = len / 96, left = gap; for (i = 1; i < q.length; i++) { var a = q[i - 1], d = dist(a, q[i]), go = left; while (go <= d) { even.push([a[0] + (q[i][0] - a[0]) * go / d, a[1] + (q[i][1] - a[1]) * go / d]); go += gap; } left = go - d; }
    var cx = (z.b[0] + z.b[2]) / 2, cy = (z.b[1] + z.b[3]) / 2, rx = z.w / 2, ry = z.h / 2;
    var err = even.reduce(function (s, p) { return s + Math.abs(Math.hypot((p[0] - cx) / rx, (p[1] - cy) / ry) - 1); }, 0) / even.length;
    if (err < 0.085 && Math.min(rx, ry) > 0.2 * Math.max(rx, ry)) { if (Math.max(rx, ry) / Math.min(rx, ry) < 1.17) rx = ry = (rx + ry) / 2; return { k: 'ellipse', x: cx, y: cy, rx: rx, ry: ry }; }
    var s = 0; even.forEach(function (p, j) { if (dist(p, [cx, cy]) > dist(even[s], [cx, cy])) s = j; });
    var ring = even.slice(s).concat(even.slice(0, s)), f = 0; ring.forEach(function (p, j) { if (dist(p, ring[0]) > dist(ring[f], ring[0])) f = j; }); ring.push(ring[0]);
    var v = corners(ring.slice(0, f + 1), 0.07 * z.D).slice(0, -1).concat(corners(ring.slice(f), 0.07 * z.D).slice(0, -1));
    for (i = 0; i < v.length && v.length > 3; i++) { var pr = v[(i + v.length - 1) % v.length], nx = v[(i + 1) % v.length]; if (dist(v[i], nx) < 0.12 * z.D || angle(pr, v[i], nx) > 2.7) { v.splice(i, 1); i = -1; } }
    return v.length === 3 ? toTri(v) : v.length === 4 ? toQuad(v) : null;
  }
  function near(t, by) { var r = Math.round(t / (Math.PI / 2)) * Math.PI / 2; return Math.abs(t - r) < by ? r : t; }
  function toTri(v) {
    /* the base is the side nearest to level */
    var tilt = [0, 1, 2].map(function (i) { var a = v[i], b = v[(i + 1) % 3]; return Math.abs(Math.sin(Math.atan2(b[1] - a[1], b[0] - a[0]))); }), i = tilt.indexOf(Math.min.apply(null, tilt));
    var A = v[i], B = v[(i + 1) % 3], C = v[(i + 2) % 3], c = dist(A, B), a = dist(B, C), b = dist(A, C), top = Math.max(a, b, c), low = Math.min(a, b, c), R = Math.PI / 2, deg = 0.15;
    if (Math.min(angle(B, A, C), angle(A, B, C), angle(A, C, B)) < 0.2) return null;
    if (top / low < 1.13) a = b = c = (a + b + c) / 3;
    else if (Math.abs(angle(B, A, C) - R) < deg) a = Math.hypot(b, c); else if (Math.abs(angle(A, B, C) - R) < deg) b = Math.hypot(a, c); else if (Math.abs(angle(A, C, B) - R) < deg) c = Math.hypot(a, b);
    else if (Math.abs(a - b) / top < 0.09) a = b = (a + b) / 2; else if (Math.abs(a - c) / top < 0.09) a = c = (a + c) / 2; else if (Math.abs(b - c) / top < 0.09) b = c = (b + c) / 2;
    var t = near(Math.atan2(B[1] - A[1], B[0] - A[0]), 0.18), side = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]) > 0 ? 1 : -1;
    var x = (c * c + b * b - a * a) / (2 * c), y = side * Math.sqrt(Math.max(0, b * b - x * x)), ct = Math.cos(t), st = Math.sin(t);
    var P = [[0, 0], [c, 0], [x, y]].map(function (q) { return [q[0] * ct - q[1] * st, q[0] * st + q[1] * ct]; }), m = [(A[0] + B[0] + C[0]) / 3, (A[1] + B[1] + C[1]) / 3], n = [(P[0][0] + P[1][0] + P[2][0]) / 3, (P[0][1] + P[1][1] + P[2][1]) / 3];
    return { k: 'poly', g: 'tri', p: flat(P.map(function (q) { return [q[0] + m[0] - n[0], q[1] + m[1] - n[1]]; })) };
  }
  function toQuad(v) {
    var L = v.map(function (p, i) { return dist(p, v[(i + 1) % 4]); }), mid = [(v[0][0] + v[1][0] + v[2][0] + v[3][0]) / 4, (v[0][1] + v[1][1] + v[2][1] + v[3][1]) / 4];
    var sq = v.every(function (p, i) { return Math.abs(angle(v[(i + 3) % 4], p, v[(i + 1) % 4]) - Math.PI / 2) < 0.29; });
    var e = [(v[1][0] - v[0][0] + v[2][0] - v[3][0]) / 2, (v[1][1] - v[0][1] + v[2][1] - v[3][1]) / 2], g = [(v[2][0] - v[1][0] + v[3][0] - v[0][0]) / 2, (v[2][1] - v[1][1] + v[3][1] - v[0][1]) / 2];
    if (sq) {
      var w = (L[0] + L[2]) / 2, h = (L[1] + L[3]) / 2, t = near(Math.atan2(e[1], e[0]), 0.21), same = Math.max(w, h) / Math.min(w, h) < 1.14; if (same) w = h = (w + h) / 2;
      if (Math.abs(Math.sin(t)) > 0.999) { t = 0; var o = w; w = h; h = o; } else if (Math.abs(Math.sin(t)) < 0.001) t = 0;
      return { k: 'poly', g: same ? 'square' : 'rect', p: quad(mid[0], mid[1], w, h, t) };
    }
    var par = Math.abs(L[0] - L[2]) < 0.15 * Math.max(L[0], L[2]) && Math.abs(L[1] - L[3]) < 0.15 * Math.max(L[1], L[3]);
    if (par) { [e, g].forEach(function (s) { var l = Math.hypot(s[0], s[1]), a = near(Math.atan2(s[1], s[0]), 0.14); s[0] = l * Math.cos(a); s[1] = l * Math.sin(a); }); v = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(function (q) { return [mid[0] + (q[0] * e[0] + q[1] * g[0]) / 2, mid[1] + (q[0] * e[1] + q[1] * g[1]) / 2]; }); }
    return { k: 'poly', g: 'quad', p: flat(v) };
  }
  /* The straight edges in some strokes. A corner inside a stroke starts a new edge. */
  function edges(strokes, D) {
    var S = [];
    strokes.forEach(function (q, n) { var v = corners(q, Math.max(10, 0.035 * D)); for (var i = 1; i < v.length; i++) if (dist(v[i - 1], v[i]) > 0.09 * D) { var t = Math.atan2(v[i][1] - v[i - 1][1], v[i][0] - v[i - 1][0]); S.push({ a: v[i - 1], b: v[i], l: dist(v[i - 1], v[i]), t: (t + 2 * Math.PI) % Math.PI, n: n }); } });
    return S;
  }
  /* All 12 edges of a box are there, so nothing more is coming. */
  function whole(strokes) { var Q = strokes.map(pairs); return edges(Q, size([].concat.apply([], Q)).D).length >= 12; }
  /* A box is edges in exactly three directions that meet at their ends: 9 edges, or 12 with the hidden ones. */
  function toBox(strokes) {
    var z = size([].concat.apply([], strokes)), fam = [];
    if (z.D < 90 || strokes.length < 2) return null; /* no box can be drawn without lifting the pen */
    var S = edges(strokes, z.D);
    if (S.length < 8 || S.length > 16) return null;
    function apart(a, b) { var d = Math.abs(a - b) % Math.PI; return Math.min(d, Math.PI - d); }
    S.slice().sort(function (a, b) { return b.l - a.l; }).forEach(function (s) {
      var f = fam.filter(function (g) { return apart(g.t, s.t) < 0.33; }).sort(function (a, b) { return apart(a.t, s.t) - apart(b.t, s.t); })[0];
      if (!f) return fam.push({ t: s.t, s: [s] });
      f.s.push(s); var X = 0, Y = 0; f.s.forEach(function (q) { X += Math.cos(2 * q.t) * q.l; Y += Math.sin(2 * q.t) * q.l; }); f.t = (Math.atan2(Y, X) / 2 + Math.PI) % Math.PI;
    });
    var big = fam.filter(function (f) { return f.s.length >= 2; });
    if (big.length !== 3 || S.length - big[0].s.length - big[1].s.length - big[2].s.length > 1) return null;
    /* every stroke must be part of the box: a label or a diagonal beside it is never swallowed */
    var used = {}; big.forEach(function (f) { f.s.forEach(function (e) { used[e.n] = 1; }); }); if (strokes.some(function (_, n) { return !used[n]; })) return null;
    var ends = [].concat.apply([], S.map(function (s, i) { return [[s.a, i], [s.b, i]]; }));
    if (ends.filter(function (e) { return ends.some(function (o) { return o[1] !== e[1] && dist(o[0], e[0]) < 0.15 * z.D; }); }).length < 0.85 * ends.length) return null;
    big.forEach(function (f) { var l = f.s.map(function (s) { return s.l; }).sort(function (a, b) { return a - b; }); f.l = l[Math.floor(l.length / 2)]; });
    if (big.some(function (f) { return f.s.some(function (e) { return e.l > 1.7 * f.l; }); })) return null; /* edges the same way are about the same length */
    big.sort(function (a, b) { return apart(a.t, Math.PI / 2) - apart(b.t, Math.PI / 2); });
    var up = big[0], flatish = big.slice(1).sort(function (a, b) { return apart(a.t, 0) - apart(b.t, 0); }), wide = flatish[0], deep = flatish[1];
    if (apart(up.t, Math.PI / 2) > 0.35) return null;
    var w = wide.l, h = up.l, d = apart(wide.t, 0) < 0.25 ? deep.l * 1.7 : deep.l;
    if (Math.max(w, h) / Math.min(w, h) < 1.22 && d / w > 0.4 && d / w < 1.7) w = h = d = 1;
    var m = Math.max(w, h, d), right = deep.t > Math.PI / 2; /* going up to the right */
    return fitBox({ k: 'box', x: (z.b[0] + z.b[2]) / 2, y: (z.b[1] + z.b[3]) / 2, z: 1, d: [w / m, d / m, h / m], a: right ? -0.6 : 0.6, e: 0.38, n: 0, u: '' }, z.w, z.h);
  }
  function read(strokes, o) {
    var Q = strokes.map(pairs).filter(function (q) { return q.length > 1; }), f = null;
    if (!Q.length) return null;
    if (Q.length === 1) f = toLine(Q[0]) || toClosed(Q[0]);
    if (!f) f = toBox(Q);
    if (!f && Q.length > 1 && Q.length < 6) { /* sides drawn one by one */
      var D = size([].concat.apply([], Q)).D, path = Q[0].slice(), rest = Q.slice(1), hit = true;
      while (rest.length && hit) hit = rest.some(function (r, i) { var e = path[path.length - 1], s = path[0], n = 0.16 * D, a = r[0], b = r[r.length - 1]; if (dist(e, a) < n) path = path.concat(r); else if (dist(e, b) < n) path = path.concat(r.slice().reverse()); else if (dist(s, b) < n) path = r.concat(path); else if (dist(s, a) < n) path = r.slice().reverse().concat(path); else return false; rest.splice(i, 1); return true; });
      if (!rest.length) f = toClosed(path);
    }
    return f ? Object.assign(f, pen(o)) : null;
  }
  function name(f) {
    if (f.k === 'box') return f.d[0] === f.d[1] && f.d[1] === f.d[2] ? 'Cube' : 'Box';
    if (f.k === 'ellipse') return f.rx === f.ry ? 'Circle' : 'Oval';
    if (f.k === 'poly') return { tri: 'Triangle', rect: 'Rectangle', square: 'Square', quad: 'Four-sided shape' }[f.g];
    return { line: 'Line', graph: 'Graph', text: 'Working', table: 'Table' }[f.k];
  }

  /* ---------- figures read back from the database ---------- */
  function valid(f) {
    function n(v, lo, hi) { return typeof v === 'number' && isFinite(v) && v >= lo && v <= hi; }
    function at() { return n(f.x, -5000, 5000) && n(f.y, -5000, 5000); }
    function texts(t, max) { return Array.isArray(t) && t.length && t.length <= max && t.every(function (l) { return typeof l === 'string' && l.length <= 160; }); }
    function pts(lo, hi) { return Array.isArray(f.p) && f.p.length >= lo && f.p.length <= hi && f.p.length % 2 === 0 && f.p.every(function (v) { return n(v, -5000, 5000); }); }
    if (f.u && !new RegExp('^(' + UNITS + ')$').test(f.u)) return false;
    if (f.s && !(Array.isArray(f.s) && f.s.length <= 4 && f.s.every(function (v) { return n(v, 0, 1e7); }))) return false;
    if (f.k === 'line') return pts(4, 4);
    if (f.k === 'poly') return pts(6, 8) && /^(tri|rect|square|quad)$/.test(f.g);
    if (f.k === 'ellipse') return at() && n(f.rx, 1, 5000) && n(f.ry, 1, 5000);
    if (f.k === 'box') return at() && n(f.z, 1e-6, 1e6) && Array.isArray(f.d) && f.d.length === 3 && f.d.every(function (v) { return n(v, 1e-6, 1e7); }) && n(f.a, -100, 100) && n(f.e, -2, 2);
    if (f.k === 'text') return at() && n(f.z, 8, 100) && texts(f.t, 30);
    if (f.k === 'table') return at() && n(f.z, 8, 100) && Array.isArray(f.t) && f.t.length === 2 && texts(f.t[0], 12) && texts(f.t[1], 12) && f.t[0].length === f.t[1].length;
    if (f.k === 'graph') { if (!(at() && n(f.gw, 100, PW * 2) && n(f.gh, 100, PH * 2) && Array.isArray(f.v) && f.v.length === 4 && f.v.every(function (v) { return n(v, -1e9, 1e9); }) && f.v[1] > f.v[0] && f.v[3] > f.v[2])) return false; try { parse(f.q); return true; } catch (e) { return false; } }
    return false;
  }

  return { fmt: fmt, parse: parse, polyText: polyText, key: key, working: working, view: view, step: step, values: values, through: through, write: write, sizes: sizes, command: command, resize: resize, outline: outline, sizeText: sizeText, facts: facts, isRight: isRight,
    boxParts: boxParts, bounds: bounds, cell: cell, hits: hits, move: move, scale: scale, place: place, read: read, whole: whole, name: name, valid: valid };
})();
if (typeof module !== 'undefined') module.exports = IBoardMaths;
