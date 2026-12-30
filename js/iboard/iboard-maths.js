/* Paisley iBoard: the maths. No page in it, so node can test it (functions/test/iboard-maths.test.js).

   Figures live in a page's ink next to the pen strokes, each with a kind `k`, a colour `c` and a line width `w`:
     line     p [x1, y1, x2, y2]
     ellipse  x, y, rx, ry            s [radius] once a size is given (circles)
     poly     p [x, y, ...], g        tri | rect | square | quad      s: the length written on each side
     box      x, y, z px per unit, d [length, width, height], a turn, e tilt        n: 1 once sizes are given
     graph    x, y, gw, gh, q the equation, v [xmin, xmax, ymin, ymax], m key points shown
     solid    x, y, z px per unit, g cylinder | cone | sphere | frustum, s [radius, height], frustum [bottom radius, top radius, height]
              v: 1 a cone standing on its point        n: 0 drawn by hand, no sizes given yet
     sci      a science diagram: see iboard-science.js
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
  /* Every part keeps f(x, y); p, its coefficients in x alone; and P, { "i,j": c } for c x^i y^j. p and P are null when it is not a polynomial. */
  function konst(v) { return { f: function () { return v; }, p: [v], P: v ? { '0,0': v } : {} }; }
  function trim(p) { p = p.map(tidyNum); while (p.length > 1 && p[p.length - 1] === 0) p.pop(); return p; }
  function join(A, B, k) { var o = Object.assign({}, A); Object.keys(B).forEach(function (t) { o[t] = tidyNum((o[t] || 0) + k * B[t]); if (!o[t]) delete o[t]; }); return o; }
  function times(A, B) {
    var o = {}, far = false;
    Object.keys(A).forEach(function (s) { Object.keys(B).forEach(function (t) { var a = s.split(','), b = t.split(','), i = +a[0] + +b[0], j = +a[1] + +b[1]; if (i + j > 8) far = true; o[i + ',' + j] = (o[i + ',' + j] || 0) + A[s] * B[t]; }); });
    return far ? null : join({}, o, 1);
  }
  function add(a, b, k) { return { y: a.y || b.y, f: function (x, y) { return a.f(x, y) + k * b.f(x, y); }, P: a.P && b.P ? join(a.P, b.P, k) : null, p: a.p && b.p ? trim(Array.from({ length: Math.max(a.p.length, b.p.length) }, function (_, i) { return (a.p[i] || 0) + k * (b.p[i] || 0); })) : null }; }
  function mul(a, b) {
    var p = null;
    if (a.p && b.p && a.p.length + b.p.length < 9) { p = Array(a.p.length + b.p.length - 1).fill(0); a.p.forEach(function (u, i) { b.p.forEach(function (v, j) { p[i + j] += u * v; }); }); p = trim(p); }
    return { y: a.y || b.y, f: function (x, y) { return a.f(x, y) * b.f(x, y); }, p: p, P: a.P && b.P ? times(a.P, b.P) : null };
  }
  function div(a, b) {
    if (b.p && b.p.length === 1) { if (!b.p[0]) throw new Error('You cannot divide by zero.'); return mul(a, konst(1 / b.p[0])); }
    return { y: a.y || b.y, f: function (x, y) { var d = b.f(x, y); return d === 0 ? NaN : a.f(x, y) / d; }, p: null, P: null };
  }
  function pow(a, b) {
    var n = b.p && b.p.length === 1 ? b.p[0] : null, r;
    if (n !== null && a.p && a.p.length === 1) { var v = Math.pow(a.p[0], n); if (!isFinite(v)) throw new Error('That power cannot be worked out.'); return konst(v); }
    if (n !== null && n >= 0 && n <= 6 && n === Math.floor(n) && a.P) { r = konst(1); for (var i = 0; i < n; i++) r = mul(r, a); if (r.p || r.P) return r; }
    return { y: a.y || b.y, f: function (x, y) { return Math.pow(a.f(x, y), b.f(x, y)); }, p: null, P: null };
  }
  function expr(src) {
    var t = [], m, rx = /\s*(\d+\.?\d*|\.\d+|sqrt|sin|cos|tan|abs|ln|log|pi|[xye]|[-+*\/^()])/gy, i = 0, trig = false;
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
      if (k === 'x') return { f: function (x) { return x; }, p: [0, 1], P: { '1,0': 1 } };
      if (k === 'y') return { y: true, f: function (x, y) { return y; }, p: null, P: { '0,1': 1 } };
      if (k === 'pi') return konst(Math.PI);
      if (k === 'e') return konst(Math.E);
      if (k === '(') { var a = sum(); if (t[i++] !== ')') throw new Error('A bracket is not closed.'); return a; }
      if (FN[k]) { var fn = FN[k], arg = power(); if (/^(sin|cos|tan)$/.test(k)) trig = true; if (arg.p && arg.p.length === 1) return konst(fn(arg.p[0])); return { y: arg.y, f: function (x, y) { return fn(arg.f(x, y)); }, p: null, P: null }; }
      throw new Error('I did not expect \u201c' + k + '\u201d there.');
    }
    var out = sum(); if (i < t.length) throw new Error(t[i] === ')' ? 'There is an extra closing bracket.' : 'I did not expect \u201c' + t[i] + '\u201d there.');
    if (out.p && !out.p.every(isFinite)) throw new Error('That cannot be worked out.');
    out.trig = trig; return out;
  }
  /* `alone` false: one of several equations, so x = 3 is a line on the plane, not a question about x. */
  function parse(text, alone) {
    var s = clean(text).trim().replace(/([xy])(\d)/g, '$1^$2'), side = s.split('='), r, a, b; /* x2 is x squared that lost its raised 2 in copying */
    if (s.length > 120) throw new Error('That equation is too long.');
    if (side.length > 2) throw new Error('Use one equals sign in each equation. Put a semicolon between two equations.');
    var isY = function (v) { return /^\s*(y|f\s*\(\s*x\s*\))\s*$/.test(v); };
    if (side.length === 1) { r = expr(s); if (r.y) throw new Error('Add an equals sign, such as x + y = 7.'); }
    else {
      a = isY(side[0]) ? expr('y') : expr(side[0]); b = isY(side[1]) ? expr('y') : expr(side[1]);
      if (isY(side[0]) && !b.y) r = b; else if (isY(side[1]) && !a.y) r = a;
      else {
        var d = add(a, b, -1);
        if (!d.y && alone !== false) { r = d; r.trig = a.trig || b.trig; }
        else {
          if (d.P && !Object.keys(d.P).some(function (k) { return k !== '0,0'; })) throw new Error('That equation has no x or y left in it.');
          var only = d.P && alone1(d.P, 1), it = { text: pretty(s), I: d.P, F: d.f, p: only, f: null };
          if (only) { it.f = function (x) { return at(only, x); }; it.from = true; } else it.two = true;
          return it;
        }
      }
    }
    r.text = 'y = ' + (r.p ? polyText(r.p) : pretty(side.length === 1 ? s : isY(side[0]) ? side[1] : isY(side[1]) ? side[0] : side[0] + '-(' + side[1] + ')'));
    if (r.p) r.I = join({ '0,1': 1 }, r.P, -1);
    return r;
  }
  function at(p, x) { return p.reduceRight(function (a, c) { return a * x + c; }, 0); }
  /* y (which = 1) or x (which = 0) on its own: the coefficients of the other letter, or null if it cannot be made the subject. */
  function alone1(I, which) {
    var me = which ? '0,1' : '1,0', out = [0], ok = !!I[me];
    Object.keys(I).forEach(function (k) { var e = k.split(',').map(Number); if (k === me) return; if (e[which]) ok = false; else { var n = e[1 - which]; while (out.length <= n) out.push(0); out[n] = -I[k] / I[me]; } });
    return ok ? trim(out) : null;
  }
  /* One equation, or up to four with semicolons between them. */
  var known = {}, count = 0;
  function curves(q) {
    q = String(q); if (known[q]) return known[q];
    var t = q.split(/[;\n]/).filter(function (v) { return v.trim(); });
    if (t.length > 4) throw new Error('Up to four equations can share a graph.');
    var out = t.length > 1 ? t.map(function (v) { return parse(v, false); }) : [parse(t[0] || '')];
    if (++count > 60) { known = {}; count = 0; }
    return (known[q] = out);
  }
  function pretty(s) { return s.replace(/\s+/g, '').replace(/([\w).])([-+=])/g, '$1 $2 ').replace(/\^2(?!\d)/g, '\u00b2').replace(/\^3(?!\d)/g, '\u00b3').replace(/-/g, '\u2212').replace(/\*/g, '\u00d7').replace(/sqrt/g, '\u221a').replace(/pi/g, '\u03c0'); }
  var SUP = ['', '', '\u00b2', '\u00b3', '\u2074', '\u2075', '\u2076', '\u2077', '\u2078'];
  function polyText(p, letter) {
    letter = letter || 'x';
    if (p.length === 2 && p[1] < 0 && p[0] > 0) return fmt(p[0]) + ' \u2212 ' + (p[1] === -1 ? '' : fmt(-p[1])) + letter; /* 7 - x reads better than -x + 7 */
    var out = '';
    for (var i = p.length - 1; i >= 0; i--) {
      if (!p[i] && !(p.length === 1)) continue;
      var v = Math.abs(p[i]), neg = p[i] < 0, body = (i && v === 1 ? '' : fmt(v)) + (i ? letter + SUP[i] : '');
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
    var E = curves(q); if (E.length === 2) return solve(E).lines; if (E.length > 2) return E.map(function (e) { return e.text; });
    var e = E[0], p = e.p, k = key(p), out = [e.text], ring = e.two && round(e.I);
    if (ring) return out.concat(['Centre (' + fmt(ring.x) + ', ' + fmt(ring.y) + ')'], ring.rx === ring.ry ? ['Radius = \u221a' + fmt(ring.rx * ring.rx) + ' ' + eqs(ring.rx)] : ['Reaches ' + fmt(ring.rx) + ' across and ' + fmt(ring.ry) + ' up from the centre']);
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
  /* ---------- two equations together: where they meet, and the working ---------- */
  /* Real roots of a polynomial of any size: between its turning points, by halving. */
  function roots(p) {
    p = trim(p); var n = p.length - 1; if (n < 1) return [];
    if (n < 3) return key(p).roots;
    var big = 1 + Math.max.apply(null, p.slice(0, n).map(function (c) { return Math.abs(c / p[n]); })), turn = [-big].concat(roots(p.slice(1).map(function (c, i) { return c * (i + 1); })), big), out = [], tiny = 1e-9 * p.reduce(function (a, c) { return a + Math.abs(c); }, 0);
    for (var i = 0; i < turn.length; i++) {
      var a = turn[i], b = turn[i + 1], fa = at(p, a);
      if (i && Math.abs(fa) < tiny * Math.pow(Math.max(1, Math.abs(a)), n)) { out.push(a); continue; }
      if (b === undefined) break;
      var fb = at(p, b); if (fa * fb >= 0) continue;
      for (var k = 0; k < 200; k++) { var m = (a + b) / 2, fm = at(p, m); if (fa * fm <= 0) b = m; else { a = m; fa = fm; } }
      out.push((a + b) / 2);
    }
    return out.map(function (v) { var w = Math.round(v * 1e6) / 1e6; return Math.abs(v - w) < 1e-8 ? w : v; }).filter(function (v, i, l) { return !i || v - l[i - 1] > 1e-7; });
  }
  function gcd(a, b) { return b ? gcd(b, a % b) : Math.abs(a); }
  function whole1(p) { return p.every(function (c) { return exact(c, 0) && Math.abs(c) < 1e7; }); }
  /* a x^2 + b x + c with whole-number factors: "(x - 1)(x - 4)", else null */
  function factors(p, v) {
    var D = p[1] * p[1] - 4 * p[2] * p[0], s = Math.round(Math.sqrt(D)); if (!whole1(p) || D < 0 || s * s !== D) return null;
    var f = [-1, 1].map(function (k) { var n = -p[1] + k * s, d = 2 * p[2], g = gcd(n, d) || 1; n /= g; d /= g; if (d < 0) { n = -n; d = -d; } return n ? '(' + (d === 1 ? '' : d) + v + (n > 0 ? ' \u2212 ' : ' + ') + Math.abs(n) + ')' : (d === 1 ? '' : d) + v; });
    return f[0] === f[1] ? f[0] + '\u00b2' : f[0].length < 3 || f[1].length > 2 ? f[0] + f[1] : f[1] + f[0];
  }
  function or(v, list) { return list.map(function (n) { return v + ' ' + eqs(n); }).join('  or  '); }
  /* "2 x 3^2 - 4": the numbers put in */
  function plug(p, n) {
    if (p.length === 2 && p[1] < 0 && p[0] > 0) return fmt(p[0]) + ' \u2212 ' + (p[1] === -1 ? '' : fmt(-p[1]) + ' \u00d7 ') + br(n);
    var o = ''; for (var i = p.length - 1; i >= 0; i--) { if (!p[i] && p.length > 1) continue; var c = Math.abs(p[i]), t = i ? (c === 1 ? '' : fmt(c) + ' \u00d7 ') + br(n) + SUP[i] : fmt(c); o += o ? (p[i] < 0 ? ' \u2212 ' : ' + ') + t : (p[i] < 0 ? '\u2212' : '') + t; } return o;
  }
  function dot(p) { return '(' + fmt(p[0]) + ', ' + fmt(p[1]) + ')'; }
  function solve(E) {
    var A = E[0], B = E[1], L = [A.text + '     (1)', B.text + '     (2)'], NO = 'These can be drawn, but not solved step by step here.';
    if (!A.I || !B.I) {
      if (!A.f || !B.f) return { pts: [], lines: L.concat(NO) };
      var wide = A.trig || B.trig ? 360 : 20, got = [], h = function (x) { return A.f(x) - B.f(x); };
      for (var i = -4000; i < 4000; i++) { var a = i / 4000 * wide, b = (i + 1) / 4000 * wide, fa = h(a), fb = h(b); if (fa === 0) { got.push(a); continue; } if (!(fa * fb < 0) || Math.abs(fa - fb) > 50) continue; for (var k = 0; k < 60; k++) { var m = (a + b) / 2; if (fa * h(m) <= 0) b = m; else { a = m; fa = h(m); } } got.push(tidyNum((a + b) / 2)); }
      got = got.map(function (x) { return [x, tidyNum(A.f(x))]; });
      return { pts: got.slice(0, 12), lines: L.concat(got.length ? 'From the graph, for x from ' + fmt(-wide) + ' to ' + wide + ':' : 'They do not meet for x from ' + fmt(-wide) + ' to ' + wide, got.slice(0, 6).map(dot), got.length > 6 ? ['and ' + (got.length - 6) + ' more'] : []) };
    }
    /* which letter to replace, and with what: the simplest choice */
    var pick = null; function offer(I, n, w) { var p = I && alone1(I, w); if (p && (!pick || p.length < pick.p.length)) pick = { p: p, n: n, w: w }; }
    offer(B.I, 2, 1); offer(A.I, 1, 1); offer(B.I, 2, 0); offer(A.I, 1, 0);
    var into = pick && pick.n === 2 ? A : B;
    if (!pick || pick.p.length > 2) {
      /* two circles: take one from the other and only a straight line is left */
      var k2 = A.I['2,0'] && B.I['2,0'] ? A.I['2,0'] / B.I['2,0'] : 0, D = k2 ? join(A.I, B.I, -k2) : null, line = D && !Object.keys(D).some(function (t) { var e = t.split(','); return +e[0] + +e[1] > 1; });
      if (line && !A.f && !B.f) { if (!D['1,0'] && !D['0,1']) return { pts: [], lines: L.concat(D['0,0'] ? 'They have the same centre and different sizes, so they never meet' : 'These are the same curve, so every point on it works') }; pick = null; offer(D, 3, 1); offer(D, 3, 0); into = A; L.push(k2 === 1 ? 'Take (2) from (1), so the squares cancel:' : 'Take ' + fmt(k2) + ' \u00d7 (2) from (1), so the squares cancel:'); }
    }
    if (!pick) return { pts: [], lines: L.concat(NO) };
    var v = pick.w ? 'x' : 'y', w = pick.w ? 'y' : 'x', src = pick.n === 1 ? A : B, sub = polyText(pick.p, v);
    if (pick.n === 3) L.push(w + ' = ' + sub + '     (3)'); else if (src.text !== w + ' = ' + sub) L.push('From (' + pick.n + '):  ' + w + ' = ' + sub);
    var both = into.f && !into.from && pick.w, other = into === A ? 1 : 2;
    L.push('Put (' + pick.n + ') into (' + other + '):', both ? into.text.slice(4) + ' = ' + sub : into.text.replace(new RegExp('(.?)' + w, 'g'), function (_, b) { return b + (/^(\d+(\.\d+)?|[xy])$/.test(sub) && !/[\w)]/.test(b) ? sub : '(' + sub + ')'); }));
    var R = [0], pw = [[1]], put = into.I;
    Object.keys(put).forEach(function (t) { var e = t.split(',').map(Number), i = e[pick.w ? 0 : 1], j = e[pick.w ? 1 : 0]; while (pw.length <= j) { var l = pw[pw.length - 1], n = Array(l.length + pick.p.length - 1).fill(0); l.forEach(function (x, a) { pick.p.forEach(function (y, b) { n[a + b] += x * y; }); }); pw.push(n); } R = rawAdd(R, Array(i).fill(0).concat(pw[j].map(function (c) { return c * put[t]; }))); });
    R = trim(R); if (R[R.length - 1] < 0) R = R.map(function (c) { return tidyNum(-c); });
    if (R.length === 1) return { pts: [], lines: L.concat(R[0] ? 'x and y disappear and what is left is not true, so they never meet' : 'Both sides are the same, so every point on the line works') };
    L.push(polyText(R, v) + ' = 0');
    if (whole1(R)) { var g = R.reduce(function (a, c) { return gcd(a, Math.round(c)); }, 0); if (g > 1 && R.length > 2) { R = R.map(function (c) { return c / g; }); L.push('Divide by ' + g + ':  ' + polyText(R, v) + ' = 0'); } }
    var X = roots(R), F = R.length === 3 && factors(R, v);
    if (R.length === 3) {
      var d = tidyNum(R[1] * R[1] - 4 * R[2] * R[0]);
      if (d < 0) return { pts: [], lines: L.concat('b\u00b2 \u2212 4ac = ' + fmt(d) + ', less than 0, so they never meet') };
      if (F) L.push(F + ' = 0'); else L.push(v + ' = (' + fmt(-R[1]) + ' \u00b1 \u221a' + fmt(d) + ') \u00f7 ' + fmt(2 * R[2]));
    }
    if (!X.length) return { pts: [], lines: L.concat('This has no real answers, so they never meet') };
    L.push(or(v, X));
    var pts = X.map(function (n) { var o = tidyNum(at(pick.p, n)), t = plug(pick.p, n), sure = exact(n, 3); L.push('When ' + v + ' ' + eqs(n) + ':  ' + w + (sure && pick.p.length > 1 && t !== fmt(o) ? ' = ' + t : '') + ' ' + (sure ? eqs(o) : '\u2248 ' + fmt(o))); return pick.w ? [n, o] : [o, n]; });
    L.push(pts.length === 1 ? (R.length === 3 ? 'They touch once, at ' : 'They meet at ') + dot(pts[0]) : 'They meet at ' + pts.slice(0, -1).map(dot).join(', ') + ' and ' + dot(pts[pts.length - 1]));
    return { pts: pts, lines: L };
  }
  /* The centre and reach of a circle or an oval that is not tilted, else null. */
  function round(I) {
    var a = I['2,0'], c = I['0,2']; if (!a || !c || a * c < 0 || Object.keys(I).some(function (k) { return !/^(2,0|0,2|1,0|0,1|0,0)$/.test(k); })) return null;
    var x = -(I['1,0'] || 0) / (2 * a), y = -(I['0,1'] || 0) / (2 * c), k = a * x * x + c * y * y - (I['0,0'] || 0);
    return k / a > 0 ? { x: tidyNum(x), y: tidyNum(y), rx: tidyNum(Math.sqrt(k / a)), ry: tidyNum(Math.sqrt(k / c)) } : null;
  }
  /* The window for several curves, or a circle: everything worth seeing, and circles that look round. */
  function viewAll(E) {
    var xs = [], ys = [], even = false; function see(x, y) { xs.push(x); ys.push(y); }
    if (E.length === 2) solve(E).pts.forEach(function (p) { see(p[0], p[1]); });
    E.forEach(function (e) {
      var o = e.two && e.I && round(e.I), k = key(e.p); if (e.two) even = true;
      if (o) { see(o.x - o.rx, o.y - o.ry); see(o.x + o.rx, o.y + o.ry); }
      if (k && k.top) { see(k.top[0], k.top[1]); see(0, k.cut); }
    });
    if (!xs.length) { if (E.some(function (e) { return e.trig; })) return [-360, 360, -3, 3]; E.forEach(function (e) { var k = key(e.p); if (k) see(0, k.cut); }); see(-5, -5); see(5, 5); }
    function span(l, least) { var a = Math.min.apply(null, l), b = Math.max.apply(null, l), w = Math.max(b - a, least); if (a > 0 && a < 1.5 * w) a = 0; if (b < 0 && -b < 1.5 * w) b = 0; w = Math.max(b - a, least); var m = (a + b) / 2; return [m - w * 0.68, m + w * 0.68]; }
    var X = span(xs, 4), Y = span(ys, 4);
    if (even) { var u = Math.max((X[1] - X[0]) / 620, (Y[1] - Y[0]) / 500), mx = (X[0] + X[1]) / 2, my = (Y[0] + Y[1]) / 2; return [mx - 310 * u, mx + 310 * u, my - 250 * u, my + 250 * u].map(tidyNum); }
    var sx = step(X[1] - X[0], 8), sy = step(Y[1] - Y[0], 8);
    return [Math.floor(X[0] / sx) * sx, Math.ceil(X[1] / sx) * sx, Math.floor(Y[0] / sy) * sy, Math.ceil(Y[1] / sy) * sy].map(tidyNum);
  }
  /* Letters as Word and PDF files write them in sums, turned back into plain ones. */
  function letters(t) { return String(t || '').replace(/[\u{1D400}-\u{1D7FF}\u210e]/gu, function (c) { return c.normalize('NFKC'); }).replace(/[\u00a0\u2000-\u200a\u202f\u205f]/g, ' ').replace(/[\u200b-\u200d\u2061-\u2064\ufeff]/g, ''); }
  function equation(t) { t = t.replace(/[.,;:?]+\s*$/, '').trim(); if (t.split('=').length !== 2 || !/[xy]/i.test(t)) return null; try { parse(t, false); return t; } catch (e) { return null; } }
  /* The equations inside a sentence: "the curve y = x² + 3x - 4 and the line y = 2x + 2". A value ("when x = 2") is not one of them. */
  function inside(text) {
    var out = [], run = [], before = '', last = '';
    function maths(w) { return /[\dxy=+\-*\/^()\u00b2\u00b3\u221a\u03c0\u00d7\u00b7\u00f7\u2212\u2013]/i.test(w) && !w.toLowerCase().replace(/f\(x\)|sqrt|sin|cos|tan|abs|ln|log|pi|e\^/g, '').replace(/[\d.xy()+\-*\/^=\u00b2\u00b3\u221a\u03c0\u00d7\u00b7\u00f7\u2212\u2013]/g, '') || /^(sin|cos|tan|ln|log|sqrt|pi)$/i.test(w); }
    function end(next) {
      var r = run; run = []; if (!r.length || r.join('').indexOf('=') < 0) return;
      /* two equations side by side, with nothing but a space between them */
      r.join(' ').replace(/([\dxy)\u00b2\u00b3])\s+(?=(?:y|f\(x\))\s*=)/gi, '$1\n').split('\n').forEach(function (t, i, all) {
        t = t.trim(); if (/^[xy]\s*=\s*[-\u2212]?[\d.]+[.,]?$/i.test(t) && (/^(at|when|where|if|for|given|that|point|from|to)$/.test(before) || (/^x/i.test(t) && (before === 'between' || (before === 'and' && /^(at|when|where|from|between)$/.test(last)))))) return;
        if (/[-+*\/^=(\u2212\u2013\u00d7]$/.test(t) && next && i === all.length - 1) return; /* "y = 2x + c": more than x and y, so not one of ours */
        for (var w = t.split(' '), n = w.length; n > 2; n--) { var e = equation(w.slice(0, n).join(' ')); if (e) { out.push(e); return; } }
        if (equation(t)) out.push(equation(t));
      });
    }
    letters(text).replace(/\[\s*\d+[^\]]*\]|\(\s*\d+\s*marks?\s*\)|\s\(\d{1,2}\)(?=\s*(;|$))/gi, ' ; ').replace(/([,;:?])/g, ' $1 ').split(/\s+/).forEach(function (w) {
      var stop = /[.]$/.test(w), core = w.replace(/[.]$/, ''); if (!w) return;
      if (core && maths(core)) { run.push(core); if (stop) end(''); return; }
      end(/^[a-z]/i.test(w) && !/^(and|or|is|at|when|where|if|for|meets?|intersects?|crosses|cuts|touch(es)?|has|on|to|from|by|the|in|with|which|that|then)$/i.test(w) && w.length < 4 ? w : ''); if (/[a-z]/i.test(w)) { last = before; before = w.toLowerCase(); }
    });
    end(''); return out;
  }
  /* Whole questions, pasted from a worksheet: [{ n: number, text, eqs: [...] }]. Words are kept as text, equations are found. */
  function split(text) {
    var out = [], q = null;
    letters(text).split(/[;\n\r]+/).forEach(function (l) {
      l = l.trim(); var m = l.match(/^(?:q(?:uestion)?\s*)?(\d{1,3})\s*[.):](?!\d)\s*(.*)$/i); if (!l) return;
      if (m || !q) { q = { n: m ? Number(m[1]) : 0, words: [], eqs: [] }; out.push(q); if (m) l = m[2]; }
      var bare = l.replace(/^(solve|draw|plot|sketch|graph|find)\b(?=\s+[-(\dxy])/i, ''), tail = l.slice(l.lastIndexOf(':') + 1), got = equation(bare) ? [equation(bare)] : null;
      [bare, tail].some(function (t) { if (got) return true; var parts = t.split(/\s+and\s+|,\s+/i).map(equation); if (parts.length && parts.every(Boolean)) got = parts; return !!got; });
      if (l) q.words.push(l); q.eqs = q.eqs.concat(got || inside(l));
    });
    return out.map(function (k) {
      /* a sentence broken over two lines may have an equation broken with it */
      var all = k.words.length > 1 ? inside(k.words.join(' ')) : []; if (all.length > k.eqs.length || (all.length === k.eqs.length && all.join('').length > k.eqs.join('').length)) k.eqs = all;
      return { n: k.n, text: k.words.join('\n'), eqs: k.eqs.slice(0, 4) };
    });
  }
  function questions(text) { return split(text).filter(function (k) { return k.eqs.length; }); }
  /* The same window, stretched so that these x values are in it. */
  function include(q, v, xs) {
    v = v.slice(); var e = curves(q)[0]; if (!e.f) return v;
    xs.forEach(function (x) { var y = e.f(x), sx = step(v[1] - v[0], 8), sy = step(v[3] - v[2], 8); if (!isFinite(y)) return; if (x <= v[0]) v[0] = Math.floor(x / sx - 0.5) * sx; if (x >= v[1]) v[1] = Math.ceil(x / sx + 0.5) * sx; sy = step(Math.max(v[3], y) - Math.min(v[2], y), 8); if (y <= v[2]) v[2] = Math.floor(y / sy - 0.5) * sy; if (y >= v[3]) v[3] = Math.ceil(y / sy + 0.5) * sy; });
    return v.map(tidyNum);
  }
  function step(range, want) { var r = range / want, m = Math.pow(10, Math.floor(Math.log10(r))), n = r / m; return tidyNum((n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * m); }
  /* A window that shows everything that matters: roots, turning point and the y axis when it is near. */
  /* How far out a cubic or higher still turns or crosses the x-axis, and a little more. */
  function bend(f) { var far = 2, h = 0.05, i; for (i = -200; i < 200; i++) { var a = f(i * h - h), b = f(i * h), c = f(i * h + h); if (b * c <= 0 || (b - a) * (c - b) <= 0) far = Math.max(far, Math.abs(i * h)); } return Math.min(10, Math.ceil(far + 0.6)); }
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
      x0 = e.trig ? -360 : -(e.p ? bend(e.f) : 5); x1 = -x0; var got = [];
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
  /* The box a class fills in: each x, the numbers put in, the y that comes out, and the point to plot. */
  function sheetFor(e, v) {
    var rows = [], ring = e.two && round(e.I), p = e.p, name = p ? 'y = ' + polyText(p) : e.text, gap = v[1] - v[0], s = e.trig ? [30, 45, 60, 90, 180].filter(function (d) { return gap / d <= 13; })[0] || 360 : gap <= 13 ? 1 : gap <= 26 ? 2 : Math.max(1, step(gap, 8)), lo = Math.ceil(v[0] / s) * s, hi = v[1]; if (s === 1 && !ring) while (hi - lo < 6) { lo--; hi++; }
    if (!e.f && !ring) return null;
    if (ring) { if (ring.rx !== ring.ry) return null; s = 2 * ring.rx <= 10 ? 1 : Math.max(1, step(2 * ring.rx, 9)); lo = Math.ceil((ring.x - ring.rx) / s - 1e-9) * s; hi = ring.x + ring.rx; name = 'y = ' + (ring.y ? fmt(ring.y) + ' ' : '') + '\u00b1 \u221a(' + fmt(ring.rx * ring.rx) + ' \u2212 ' + (ring.x ? '(x ' + (ring.x > 0 ? '\u2212 ' : '+ ') + fmt(Math.abs(ring.x)) + ')\u00b2' : 'x\u00b2') + ')'; }
    for (var x = lo; x <= hi + 1e-9 && rows.length < 13; x = tidyNum(x + s)) {
      if (ring) { var d = tidyNum(ring.rx * ring.rx - (x - ring.x) * (x - ring.x)), r = Math.sqrt(Math.max(0, d)), a = [tidyNum(ring.y - r), tidyNum(ring.y + r)], two = r ? fmt(a[0]) + ' or ' + fmt(a[1]) : fmt(a[0]); rows.push([fmt(x), (ring.y ? fmt(ring.y) + ' ' : '') + '\u00b1\u221a(' + fmt(ring.rx * ring.rx) + ' \u2212 ' + fmt((x - ring.x) * (x - ring.x)) + ') = ' + (ring.y ? fmt(ring.y) + ' ' : '') + '\u00b1\u221a' + fmt(d), two, r ? '(' + fmt(x) + ', \u00b1' + (ring.y ? '\u2026' : fmt(r)) + ')' : dot([x, a[0]])]); if (r && ring.y) rows[rows.length - 1][3] = dot([x, a[0]]) + ' ' + dot([x, a[1]]); continue; }
      var y = e.f(x), t; if (!isFinite(y)) { rows.push([fmt(x), 'no value here', '\u2013', '\u2013']); continue; }
      if (p) { t = plug(p, x); var parts = p.map(function (c, i) { return c ? tidyNum(c * Math.pow(x, i)) : null; }).filter(function (c) { return c !== null; }).reverse(); if (parts.length > 1 && (p.length > 2 || Math.abs(p[1]) !== 1)) t += ' = ' + parts.map(function (c, i) { return i ? (c < 0 ? '\u2212 ' : '+ ') + fmt(Math.abs(c)) : fmt(c); }).join(' '); }
      else t = e.text.replace(/^[^=]*=\s*/, '').replace(/\(x\)/g, '(' + fmt(x) + ')').replace(/x/g, br(x));
      rows.push([fmt(x), t, fmt(y), dot([x, tidyNum(Number(y.toFixed(3)))])]);
    }
    return rows.length ? [['x', name, 'y', 'Point']].concat(rows) : null;
  }
  /* A table for each equation in a graph. */
  function sheets(q, v) { var E = curves(q), o = E.map(function (e) { return e.two && round(e.I); }).filter(Boolean)[0]; /* beside a circle, a line is worked out across the circle */ if (o && E.length > 1) v = [Math.floor(o.x - o.rx), Math.ceil(o.x + o.rx), v[2], v[3]]; return E.map(function (e) { return sheetFor(e, v); }).filter(Boolean); }
  function grid(t, z, c) { return { k: 'grid', c: c || '#263331', w: 3, x: 0, y: 0, z: z || 20, t: t }; }
  /* Column widths and row height of a table with working. */
  function lay(f) { return { w: f.t[0].map(function (_, i) { return f.z * (1.3 + 0.56 * Math.max.apply(null, f.t.map(function (r) { return r[i].length; }))); }), h: f.z * 1.62 }; }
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
    if (kind === 'cylinder' || kind === 'cone' || kind === 'sphere' || kind === 'frustum') {
      if (kind === 'frustum' && n[0] === n[1]) throw new Error('The two radii of a frustum are different. For equal ones, type cylinder ' + n[0] + ' x ' + n[2] + '.');
      var wide = kind === 'frustum' ? Math.max(n[0], n[1]) : n[0], hi = kind === 'sphere' ? 2 * wide : n[n.length - 1] + 0.56 * wide; return Object.assign(f, { k: 'solid', g: kind, x: o.x, y: o.y, z: Math.min(S / hi, S * 1.1 / (2 * wide)), s: n.slice(), u: u }); }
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
  function graph(q, o) { var E = curves(q), v = E.length > 1 || E[0].two ? viewAll(E) : view(E[0]); return Object.assign(pen(o), { k: 'graph', x: o.x - 310, y: o.y - 250, gw: 620, gh: 500, q: String(q).trim(), v: v, m: 1 }); }
  function quad(cx, cy, w, h, t) { var c = Math.cos(t), s = Math.sin(t); return [[-1, 1], [1, 1], [1, -1], [-1, -1]].reduce(function (p, q) { var x = q[0] * w / 2, y = q[1] * h / 2; return p.concat(cx + x * c - y * s, cy + x * s + y * c); }, []); }
  var POINTS = /^\(\s*-?[\d.]+\s*,/;
  var NEED = 'A box needs three sizes, such as 3 x 6 x 4. A cube needs one.';
  /* One line of typing to a figure. Throws an Error that says what to type instead. */
  function command(text, o) {
    var lab = typeof IBoardScience !== 'undefined' && IBoardScience.command(text, o); if (lab) return lab;
    var s = clean(text).trim(), m = s.match(/^(cube|cuboid|box|square|rectangle|circle|triangle|cylinder|cone|sphere|frustum)\b[\s:]*(.*)$/), z;
    if (!s) throw new Error('Type sizes like 3 x 6 x 4, or an equation like y = x^2 - 2x - 3.');
    if (m) {
      z = sizes(m[2]); var w = m[1], n = z ? z.n : [], one = n.length === 1;
      if (w === 'circle') { if (!one) throw new Error('Type the radius, such as circle 5.'); return make('circle', n, z.u, o); }
      if (w === 'sphere') { if (!one) throw new Error('Type the radius, such as sphere 5.'); return make(w, n, z.u, o); }
      if (w === 'cylinder' || w === 'cone') { if (n.length !== 2) throw new Error('Type the radius and the height, such as ' + w + ' 3 x 8.'); return make(w, n, z.u, o); }
      if (w === 'frustum') { if (n.length !== 3) throw new Error('Type the bottom radius, the top radius and the height, such as frustum 6 x 3 x 8.'); return make(w, n, z.u, o); }
      if (w === 'square') { if (!one && !(n.length === 2 && n[0] === n[1])) throw new Error('A square needs one size, such as square 4.'); return make('rect', [n[0], n[0]], z.u, o); }
      if (w === 'rectangle') { if (n.length !== 2) throw new Error('A rectangle needs two sizes, such as rectangle 3 x 6.'); return make('rect', n, z.u, o); }
      if (w === 'triangle') { if (n.length !== 3) throw new Error('Type the three sides, such as triangle 3 4 5.'); return make('tri', n, z.u, o); }
      if (one) return make('box', [n[0], n[0], n[0]], z.u, o);
      if (n.length !== 3) throw new Error(NEED);
      return make('box', n, z.u, o);
    }
    if (POINTS.test(s)) return graph(write(through(s)), o);
    var Q = questions(text); if (Q.length === 1 && (Q[0].eqs.length > 1 || Q[0].text !== Q[0].eqs[0])) return graph(Q[0].eqs.join('; '), o);
    z = /[*x]|by|,|\d\s+\d/.test(s) && !/x\s*(\^|$|[-+=])/.test(s) ? sizes(s) : null;
    if (z && z.n.length === 2) return make('rect', z.n, z.u, o);
    if (z && z.n.length === 3) return make('box', z.n, z.u, o);
    if (z) throw new Error('Type two sizes for a rectangle or three for a box, such as 3 x 6 x 4.');
    return graph(s, o);
  }
  /* The same figure with new sizes, about as big on the page as it was. */
  function resize(f, text) {
    if (f.k === 'sci') return IBoardScience.set(f, text);
    if (f.k === 'graph') { var g = graph(POINTS.test(clean(text).trim()) ? write(through(text)) : text, { c: f.c, w: f.w, x: 0, y: 0 }); g.x = f.x; g.y = f.y; g.gw = f.gw; g.gh = f.gh; g.m = f.m; return g; }
    var z = sizes(text), b = bounds(f), o = { c: f.c, w: f.w, x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2, size: Math.max(120, b[3] - b[1], (b[2] - b[0]) / 1.3) }, n = z ? z.n : [], r;
    if (f.k === 'box') { if (n.length === 1) n = [n[0], n[0], n[0]]; if (n.length !== 3) throw new Error(NEED); r = make('box', n, z.u, o); r.a = f.a; r.e = f.e; return fitBox(r, o.size * 1.15, o.size); }
    if (f.k === 'solid') { if (n.length !== f.s.length) throw new Error(f.g === 'sphere' ? 'Type the radius, such as 5 cm.' : f.g === 'frustum' ? 'Type the bottom radius, the top radius and the height, such as 6 x 3 x 8.' : 'Type the radius and the height, such as 3 x 8.'); r = make(f.g, n, z.u, o); if (f.v) r.v = 1; return r; }
    if (f.k === 'ellipse') { if (n.length !== 1) throw new Error('Type the radius, such as 5 cm.'); return make('circle', n, z.u, o); }
    if (f.g === 'tri') { if (n.length !== 3) throw new Error('Type the three sides, such as 3 4 5.'); return make('tri', n, z.u, o); }
    if (n.length === 1) n = [n[0], n[0]];
    if (n.length !== 2) throw new Error('Type two sizes, such as 3 x 6.');
    return make('rect', n, z.u, o);
  }
  function sizeText(f) { if (f.k === 'graph') return f.q; if (f.k === 'sci') return f.o || ''; var u = f.u ? ' ' + f.u : ''; if (f.k === 'box') return f.n ? f.d.join(' x ') + u : ''; if (!f.s || f.n === 0) return ''; return (f.k === 'ellipse' ? String(f.s[0]) : f.g === 'tri' ? f.s.join(', ') : f.s.join(' x ')) + u; }
  function facts(f) {
    if (f.k === 'sci') return IBoardScience.facts(f);
    var u = f.u ? ' ' + f.u : '', u2 = u && u + '\u00b2', u3 = u && u + '\u00b3', X = ' \u00d7 ', s = f.s;
    if (f.k === 'box' && f.n) { var d = f.d, F = d.map(fmt), v = d[0] * d[1] * d[2], a = 2 * (d[0] * d[1] + d[0] * d[2] + d[1] * d[2]); return ['Volume = ' + F.join(X) + ' ' + eqs(v) + u3, 'Surface area = 2 \u00d7 (' + F[0] + X + F[1] + ' + ' + F[0] + X + F[2] + ' + ' + F[1] + X + F[2] + ') ' + eqs(a) + u2]; }
    if (!s) return [];
    if (f.k === 'solid') {
      var R2 = s[0], H = s[1], r2 = fmt(R2) + '\u00b2', PI = '\u03c0';
      if (f.n === 0) return {
        sphere: ['Volume = 4/3 \u00d7 \u03c0r\u00b3', 'Surface area = 4\u03c0r\u00b2'],
        cylinder: ['Volume = \u03c0r\u00b2h', 'Surface area = 2\u03c0r\u00b2 + 2\u03c0rh'],
        cone: ['Volume = 1/3 \u00d7 \u03c0r\u00b2h', 'Slant height l = \u221a(r\u00b2 + h\u00b2)', 'Surface area = \u03c0r\u00b2 + \u03c0rl'],
        frustum: ['Volume = 1/3 \u00d7 \u03c0h(R\u00b2 + Rr + r\u00b2)', 'Slant height l = \u221a((R \u2212 r)\u00b2 + h\u00b2)', 'Surface area = \u03c0(R\u00b2 + r\u00b2) + \u03c0l(R + r)']
      }[f.g].concat('Type the sizes to work it out.');
      if (f.g === 'frustum') {
        /* the way it is taught: the whole cone, less the small cone that was cut off */
        var A = Math.max(s[0], s[1]), B = Math.min(s[0], s[1]), T = s[2], all = T * A / (A - B), cut = all - T, slant = Math.sqrt((A - B) * (A - B) + T * T), third = '1/3' + X + PI + X;
        return ['Height of the whole cone = ' + fmt(T) + X + fmt(A) + ' \u00f7 (' + fmt(A) + ' \u2212 ' + fmt(B) + ') ' + eqs(all) + u,
          'Height of the cone cut off = ' + fmt(all) + ' \u2212 ' + fmt(T) + ' ' + eqs(cut) + u,
          'Whole cone = ' + third + fmt(A) + '\u00b2' + X + fmt(all) + ' ' + eqs(Math.PI * A * A * all / 3) + u3,
          'Cone cut off = ' + third + fmt(B) + '\u00b2' + X + fmt(cut) + ' ' + eqs(Math.PI * B * B * cut / 3) + u3,
          'Volume of the frustum = whole cone \u2212 cone cut off ' + eqs(Math.PI * T * (A * A + A * B + B * B) / 3) + u3,
          'Check: 1/3 \u00d7 \u03c0h(R\u00b2 + Rr + r\u00b2) gives the same.',
          'Slant height = \u221a((' + fmt(A) + ' \u2212 ' + fmt(B) + ')\u00b2 + ' + fmt(T) + '\u00b2) ' + eqs(slant) + u,
          'Surface area = \u03c0(R\u00b2 + r\u00b2) + \u03c0l(R + r) ' + eqs(Math.PI * (A * A + B * B + slant * (A + B))) + u2];
      }
      if (f.g === 'sphere') return ['Volume = 4/3' + X + PI + X + fmt(R2) + '\u00b3 ' + eqs(4 / 3 * Math.PI * R2 * R2 * R2) + u3, 'Surface area = 4' + X + PI + X + r2 + ' ' + eqs(4 * Math.PI * R2 * R2) + u2];
      if (f.g === 'cylinder') return ['Volume = ' + PI + X + r2 + X + fmt(H) + ' ' + eqs(Math.PI * R2 * R2 * H) + u3, 'Surface area = 2' + PI + 'r\u00b2 + 2' + PI + 'rh ' + eqs(2 * Math.PI * R2 * (R2 + H)) + u2];
      var sl = Math.sqrt(R2 * R2 + H * H);
      return ['Volume = 1/3' + X + PI + X + r2 + X + fmt(H) + ' ' + eqs(Math.PI * R2 * R2 * H / 3) + u3, 'Slant height = \u221a(' + r2 + ' + ' + fmt(H) + '\u00b2) ' + eqs(sl) + u, 'Surface area = ' + PI + 'r\u00b2 + ' + PI + 'rl ' + eqs(Math.PI * R2 * (R2 + sl)) + u2];
    }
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
    if (f.k === 'sci') { var q = IBoardScience.size(f); return [f.x, f.y, f.x + q[0], f.y + q[1]]; }
    var p = f.p, i, b;
    if (p) { b = [1e9, 1e9, -1e9, -1e9]; for (i = 0; i < p.length; i += 2) { b[0] = Math.min(b[0], p[i]); b[1] = Math.min(b[1], p[i + 1]); b[2] = Math.max(b[2], p[i]); b[3] = Math.max(b[3], p[i + 1]); } return b; }
    if (f.k === 'solid') { var fat = f.g === 'frustum' ? Math.max(f.s[0], f.s[1]) : f.s[0], sw = fat * f.z, sh = f.g === 'sphere' ? sw : (f.s[f.s.length - 1] + 0.56 * fat) * f.z / 2; return [f.x - sw, f.y - sh, f.x + sw, f.y + sh]; }
    if (f.k === 'ellipse') return [f.x - f.rx, f.y - f.ry, f.x + f.rx, f.y + f.ry];
    if (f.k === 'box') { var s = boxSpan(f); return [f.x - s[0] * f.z / 2, f.y - s[1] * f.z / 2, f.x + s[0] * f.z / 2, f.y + s[1] * f.z / 2]; }
    if (f.k === 'graph') return [f.x, f.y, f.x + f.gw, f.y + f.gh];
    if (f.k === 'text') return [f.x, f.y, f.x + f.z * 0.56 * Math.max.apply(null, f.t.map(function (l) { return l.length; })), f.y + f.z * 1.5 * f.t.length];
    if (f.k === 'grid') { var L = lay(f); return [f.x, f.y, f.x + L.w.reduce(function (a, b) { return a + b; }, 0), f.y + L.h * f.t.length]; }
    var c = cell(f); return [f.x, f.y, f.x + c[0] * (f.t[0].length + 1), f.y + c[1] * 2];
  }
  function cell(f) { return [f.z * Math.max(1.8, 0.8 + 0.6 * Math.max.apply(null, f.t[0].concat(f.t[1]).map(function (t) { return t.length; }))), f.z * 1.7]; }
  /* The lines a figure is made of, as strokes, for the eraser and for picking. Graphs, working and tables have none. */
  function outline(f) {
    var o = [], i;
    if (f.k === 'line') return [f.p];
    if (f.k === 'poly') return [f.p.concat(f.p[0], f.p[1])];
    if (f.k === 'ellipse') { for (i = 0; i <= 48; i++) o.push(f.x + f.rx * Math.cos(i / 48 * 2 * Math.PI), f.y + f.ry * Math.sin(i / 48 * 2 * Math.PI)); return [o]; }
    if (f.k === 'solid') { var q = bounds(f); return [[q[0], q[1], q[2], q[1], q[2], q[3], q[0], q[3], q[0], q[1]]]; }
    if (f.k === 'box') return boxParts(f).E.map(function (e) { return [f.x + e.a[0] * f.z, f.y + e.a[1] * f.z, f.x + e.b[0] * f.z, f.y + e.b[1] * f.z]; });
    return [];
  }
  function hits(f, x, y, r) { var b = bounds(f); return x >= b[0] - r && x <= b[2] + r && y >= b[1] - r && y <= b[3] + r; }
  function move(f, dx, dy) { var g = Object.assign({}, f); if (f.p) g.p = f.p.map(function (v, i) { return v + (i % 2 ? dy : dx); }); else { g.x += dx; g.y += dy; } return g; }
  /* Grown or shrunk from its top left corner. */
  function scale(f, kx, ky) {
    var b = bounds(f), k = Math.max(kx, ky), g = Object.assign({}, f), w = b[2] - b[0], h = b[3] - b[1];
    if (f.k === 'sci') { g.z = Math.max(0.15, Math.min(4, f.z * k)); return g; }
    if (f.k === 'graph') { g.gw = Math.max(260, Math.min(PW, w * kx)); g.gh = Math.max(220, Math.min(PH, h * ky)); return g; }
    k = Math.max(k, 40 / Math.max(w, h)); k = Math.min(k, PW / Math.max(w, 1), 2 * PH / Math.max(h, 1));
    if (f.p) g.p = f.p.map(function (v, i) { return b[i % 2] + (v - b[i % 2]) * k; });
    else if (f.k === 'ellipse') { g.rx *= k; g.ry *= k; g.x = b[0] + g.rx; g.y = b[1] + g.ry; }
    else if (f.k === 'box' || f.k === 'solid') { g.z *= k; g.x = b[0] + w * k / 2; g.y = b[1] + h * k / 2; }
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
    if (L < 40 || len > 1.2 * L || q.some(function (p) { return off(p, a, b) > 0.075 * L; })) return null;
    var t = Math.atan2(b[1] - a[1], b[0] - a[0]), r = Math.round(t / (Math.PI / 2)) * Math.PI / 2;
    if (Math.abs(t - r) < 0.09) { var m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], c = Math.cos(r) * L / 2, s = Math.sin(r) * L / 2; a = [m[0] - c, m[1] - s]; b = [m[0] + c, m[1] + s]; }
    return { k: 'line', p: flat([a, b]) };
  }
  function angle(a, v, b) { var t = Math.abs(Math.atan2(a[1] - v[1], a[0] - v[0]) - Math.atan2(b[1] - v[1], b[0] - v[0])); return t > Math.PI ? 2 * Math.PI - t : t; }
  /* Where the hand really closed the shape: the ends that run past each other are cut off. */
  function shut(q) {
    var n = q.length, m = Math.max(1, Math.floor(n * 0.22)), best = [1e9, 0, n - 1], back = [0], i, j; for (i = 1; i < n; i++) back.push(back[i - 1] + dist(q[i - 1], q[i]));
    for (i = 0; i < m; i++) for (j = n - m; j < n; j++) { var c = dist(q[i], q[j]) + 0.12 * (back[i] + back[n - 1] - back[j]); if (c < best[0]) best = [c, i, j]; }
    return q.slice(best[1], best[2] + 1);
  }
  function toClosed(q) {
    q = shut(q); var z = size(q), len = meant(q), i, D = z.D;
    if (D < 42 || q.length < 6 || dist(q[0], q[q.length - 1]) > 0.27 * D || len < 1.6 * D || len > 4.4 * D) return null;
    /* even spacing, so a slow corner does not count for more */
    q = q.concat([q[0]]); len = along(q);
    var even = [q[0]], gap = len / 96, left = gap; for (i = 1; i < q.length; i++) { var a = q[i - 1], d = dist(a, q[i]), go = left; while (go <= d) { even.push([a[0] + (q[i][0] - a[0]) * go / d, a[1] + (q[i][1] - a[1]) * go / d]); go += gap; } left = go - d; }
    /* each answer is scored by how far the drawing is from it, and the closest wins */
    var cx = (z.b[0] + z.b[2]) / 2, cy = (z.b[1] + z.b[3]) / 2, rx = z.w / 2, ry = z.h / 2, best = null;
    function offer(score, make) { if (score < 0.046 && (!best || score < best[0])) best = [score, make]; }
    if (Math.min(rx, ry) > 0.2 * Math.max(rx, ry)) offer(0.001 + even.reduce(function (s, p) { return s + Math.abs(Math.hypot((p[0] - cx) / rx, (p[1] - cy) / ry) - 1); }, 0) / even.length * Math.sqrt(rx * ry) / D, function () { if (Math.max(rx, ry) / Math.min(rx, ry) < 1.17) rx = ry = (rx + ry) / 2; return { k: 'ellipse', x: cx, y: cy, rx: rx, ry: ry }; });
    var s = 0; even.forEach(function (p, j) { if (dist(p, [cx, cy]) > dist(even[s], [cx, cy])) s = j; });
    var ring = even.slice(s).concat(even.slice(0, s)), f = 0; ring.forEach(function (p, j) { if (dist(p, ring[0]) > dist(ring[f], ring[0])) f = j; }); ring.push(ring[0]);
    [0.045, 0.07, 0.1, 0.135].forEach(function (eps) {
      var v = corners(ring.slice(0, f + 1), eps * D).slice(0, -1).concat(corners(ring.slice(f), eps * D).slice(0, -1));
      for (var i = 0; i < v.length && v.length > 3; i++) { var pr = v[(i + v.length - 1) % v.length], nx = v[(i + 1) % v.length]; if (dist(v[i], nx) < 0.12 * D || angle(pr, v[i], nx) > 2.65) { v.splice(i, 1); i = -1; } }
      if (v.length < 3 || v.length > 6) return;
      v = straighten(v, ring, D);
      var miss = ring.reduce(function (s, p) { return s + Math.min.apply(null, v.map(function (a, i) { return toSeg(p, a, v[(i + 1) % v.length]); })); }, 0) / ring.length / D;
      offer(miss + (v.length > 4 ? 0.007 : 0), function () { return v.length === 3 ? toTri(v) : v.length === 4 ? toQuad(v) : toNgon(v); });
    });
    return best ? best[1]() : null;
  }
  function toSeg(p, a, b) { var x = b[0] - a[0], y = b[1] - a[1], l = x * x + y * y, t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / l)) : 0; return Math.hypot(a[0] + t * x - p[0], a[1] + t * y - p[1]); }
  /* Corners drawn round are put back: each side is the best line through its middle, and corners are where sides cross. */
  function straighten(v, ring, D) {
    var at = v.map(function (p) { return ring.indexOf(p); }), n = ring.length - 1, side = v.map(function (_, i) {
      var a = at[i], len = (at[(i + 1) % v.length] - a + n) % n, pts = []; for (var k = Math.ceil(len * 0.2); k <= len * 0.8; k++) pts.push(ring[(a + k) % n]);
      if (pts.length < 3) return null;
      var mx = 0, my = 0, xx = 0, xy = 0, yy = 0; pts.forEach(function (p) { mx += p[0] / pts.length; my += p[1] / pts.length; }); pts.forEach(function (p) { var x = p[0] - mx, y = p[1] - my; xx += x * x; xy += x * y; yy += y * y; });
      var t = Math.atan2(2 * xy, xx - yy) / 2; return [mx, my, Math.cos(t), Math.sin(t)];
    });
    return v.map(function (p, i) {
      var a = side[(i + v.length - 1) % v.length], b = side[i]; if (!a || !b) return p;
      var c = a[2] * b[3] - a[3] * b[2]; if (Math.abs(c) < 0.2) return p;
      var t = ((b[0] - a[0]) * b[3] - (b[1] - a[1]) * b[2]) / c, q = [a[0] + a[2] * t, a[1] + a[3] * t]; return dist(p, q) < 0.2 * D ? q : p;
    });
  }
  /* Five or six sides become regular, if they were drawn nearly so. */
  function toNgon(v) {
    var n = v.length, c = [0, 0]; v.forEach(function (p) { c[0] += p[0] / n; c[1] += p[1] / n; });
    var R = v.map(function (p) { return dist(p, c); }), r = R.reduce(function (a, b) { return a + b; }, 0) / n, L = v.map(function (p, i) { return dist(p, v[(i + 1) % n]); });
    if (Math.max.apply(null, R) > 1.5 * Math.min.apply(null, R) || Math.max.apply(null, L) > 2.3 * Math.min.apply(null, L)) return null;
    var X = 0, Y = 0; v.forEach(function (p) { var t = n * Math.atan2(p[1] - c[1], p[0] - c[0]); X += Math.cos(t); Y += Math.sin(t); });
    var t0 = Math.atan2(Y, X) / n, flat1 = -Math.PI / 2, turn = 2 * Math.PI / n, gap = ((t0 - flat1) % turn + turn * 1.5) % turn - turn / 2; if (Math.abs(gap) < 0.16) t0 = flat1;
    var p = []; for (var i = 0; i < n; i++) p.push(c[0] + r * Math.cos(t0 + i * turn), c[1] + r * Math.sin(t0 + i * turn)); return { k: 'poly', g: 'ngon', p: p };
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
    if (strokes.some(isRound) || strokes.some(isRing)) return null; /* a cylinder still being drawn */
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
    if (ends.filter(function (e) { return ends.some(function (o) { return o[1] !== e[1] && dist(o[0], e[0]) < 0.15 * z.D; }); }).length < 0.78 * ends.length) return null;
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
  /* Points spread evenly along a line, about `gap` apart. */
  function spread(q, gap) {
    var len = along(q), n = Math.max(2, Math.round(len / gap)), out = [q[0]], step = len / n, left = step;
    for (var i = 1; i < q.length; i++) { var a = q[i - 1], d = dist(a, q[i]), go = left; while (go <= d && d) { out.push([a[0] + (q[i][0] - a[0]) * go / d, a[1] + (q[i][1] - a[1]) * go / d]); go += step; } left = go - d; }
    return out;
  }
  function oval(cx, cy, rx, ry, from, to, n) { var o = []; for (var i = 0; i <= n; i++) { var t = from + (to - from) * i / n; o.push([cx + rx * Math.cos(t), cy + ry * Math.sin(t)]); } return o; }
  function toLines(p, lines) { /* runs thousands of times for one drawing, so no toSeg() here */
    var b = 1e18, px = p[0], py = p[1];
    for (var i = 0; i < lines.length; i++) for (var l = lines[i], j = 1; j < l.length; j++) {
      var a = l[j - 1], c = l[j], x = c[0] - a[0], y = c[1] - a[1], n = x * x + y * y, dx = px - a[0], dy = py - a[1], t = n ? (dx * x + dy * y) / n : 0;
      t = t < 0 ? 0 : t > 1 ? 1 : t; dx -= t * x; dy -= t * y; n = dx * dx + dy * dy; if (n < b) b = n;
    }
    return Math.sqrt(b);
  }
  /* A cylinder, cone, frustum or sphere, in the ways people draw them: the round ends whole or only the front half, the
     sides one by one or in one go. One outline with two round ends is fitted to the drawing: an end of no width is the
     point of a cone, equal ends are a cylinder. Every stroke must lie on it, and every part of it must be drawn. */
  function toSolid(strokes) {
    var z = size([].concat.apply([], strokes)), D = z.D, b = z.b, mid = (b[0] + b[2]) / 2;
    if (D < 90 || strokes.length > 14 || Math.min(z.w, z.h) < 0.2 * D) return null;
    var total = strokes.reduce(function (t, q) { return t + along(q); }, 0); if (total < 2 * D || total > 9 * D) return null;
    if (strokes.length > 1 && strokes.filter(function (q) { return size(q).D > 0.3 * D; }).length < Math.min(2, strokes.length - 1)) return null; /* writing: many small strokes */
    if (strokes.every(toLine)) return null;
    var ball = toBall(strokes); if (ball) return ball;
    if (strokes.some(function (q) { var c = toClosed(q); return c && c.k === 'ellipse' && c.rx === c.ry; })) return null; /* a circle with lines on it, not a round end seen from the side */
    var parts = strokes.map(function (q) { return spread(q, D / 22); }), pts = [].concat.apply([], parts);
    /* v: middle of the top, middle of the bottom, top radius, bottom radius, top, bottom, how open the ends look */
    function shape(v) {
      var et = v[2] * v[6], eb = v[3] * v[6];
      return { top: oval(v[0], v[4], v[2], et, 0, 2 * Math.PI, 16), low: oval(v[1], v[5], v[3], eb, 0, Math.PI, 9), back: oval(v[1], v[5], v[3], eb, Math.PI, 2 * Math.PI, 9), a: spread([[v[0] - v[2], v[4]], [v[1] - v[3], v[5]]], D / 9), b: spread([[v[0] + v[2], v[4]], [v[1] + v[3], v[5]]], D / 9) };
    }
    function mean(a, lines) { return a.reduce(function (t, p) { return t + toLines(p, lines); }, 0) / a.length / D; }
    function miss(v) {
      if (v[2] < 0 || v[3] < 0 || v[5] - v[4] < 0.1 * D || v[6] < 0 || v[6] > 0.62) return 9;
      var s = shape(v), need = s.top.concat(s.low, s.a, s.b); return mean(pts, [s.top, s.low, s.back, s.a, s.b]) + mean(need, parts);
    }
    var R = z.w / 2, starts = [[1, 1], [0, 1], [1, 0], [0.5, 1], [1, 0.5]].map(function (k) { var t = R * k[0], l = R * k[1], v = [mid, mid, t, l, b[1] + 0.3 * t, b[3] - 0.3 * l, 0.3]; return { v: v, m: miss(v) }; }).sort(function (a, c) { return a.m - c.m; });
    if (starts[0].m > 0.08) return null;
    var best = null;
    starts.slice(0, 2).forEach(function (go) {
      if (go.m > 0.1) return;
      for (var step = 0.06, turn = 0; step > 0.004 && turn < 30; turn++) {
        var was = go.m;
        for (var i = 0; i < 7; i++) [1, -1].some(function (way) { var v = go.v.slice(); v[i] += way * step * (i === 6 ? 1 : D); var m = miss(v); if (m < go.m) { go.v = v; go.m = m; return true; } });
        if (go.m > was - 0.0008) step /= 2;
        if (turn === 2 && go.m > 0.055 || turn === 5 && go.m > 0.045) return; /* writing and other shapes stop here, so a busy page stays quick */
      }
      if (!best || go.m < best.m) best = go;
    });
    if (!best || best.m > 0.045) return null;
    var v = best.v, s = shape(v), lines = [s.top, s.low, s.back, s.a, s.b], fat = Math.max(v[2], v[3]), tall = v[5] - v[4];
    if (Math.abs(v[0] - v[1]) > 0.24 * fat || v[6] < 0.1 || v[6] > 0.59 || tall < 0.3 * fat) return null; /* leaning, or a circle with lines on it */
    var fine = [].concat.apply([], strokes.map(function (q) { return spread(q, fat / 40); })), seen = [bow(fine, v[1], v[3], 1), bow(fine, v[0], v[2], -1)].filter(function (_, i) { return v[3 - i] > 0.2 * fat; });
    if (seen.reduce(function (a, c) { return a + c; }, 0) / seen.length < (strokes.some(isRound) ? -1 : strokes.length > 1 && strokes.some(isRing) ? 0.06 : 0.17)) return null; /* straight ends: a triangle or a four-sided shape */
    if (parts.some(function (q) { return mean(q, lines) > 0.035; })) return null; /* a label or another line is never swallowed */
    var ends = [[v[2], s.top], [v[3], s.low]].filter(function (e) { return e[0] > 0.2 * fat; }).map(function (e) { return e[1]; });
    if (ends.concat([s.a, s.b]).some(function (q) { return mean(q, parts) > 0.04; })) return null;
    var t = v[2] / fat, l = v[3] / fat, f = { k: 'solid', x: (v[0] + v[1]) / 2, y: (v[4] + v[5]) / 2, z: Math.max(fat, tall), n: 0, u: '' }, h = tall / f.z, w = fat / f.z;
    if (t < 0.2 || l < 0.2) { f.g = 'cone'; f.s = [w, h]; if (l < 0.2) f.v = 1; }
    else if (Math.min(t, l) > 0.83) { f.g = 'cylinder'; f.s = [(v[2] + v[3]) / 2 / f.z, h]; }
    else { f.g = 'frustum'; f.s = [w * l, w * t, h]; }
    return f;
  }
  /* How far the lowest (way 1) or highest (way -1) edge bows out between x - r and x + r, as height over width of an oval.
     Both sides are averaged, so a tilt does not count, and so are many narrow strips, so a shaky hand counts for little. */
  function bow(pts, x, r, way) {
    var low = {}; pts.forEach(function (p) { var k = Math.floor((p[0] - x) / r * 12.5); if (low[k] === undefined || p[1] * way > low[k]) low[k] = p[1] * way; });
    function edge(from, to) { var t = 0, n = 0; for (var k = from; k <= to; k++) if (low[k] !== undefined) { t += low[k]; n++; } return n ? t / n : NaN; }
    return (edge(-4, 3) - (edge(-12, -9) + edge(8, 11)) / 2) / r / 0.4 || 0;
  }
  /* A flat loop, too thin for toClosed(). An oval fills 0.79 of the box around it, a rectangle all of it. */
  function isRing(q) {
    var z = size(q), a = 0; q.forEach(function (p, i) { var n = q[(i + 1) % q.length]; a += (p[0] * n[1] - n[0] * p[1]) / 2; }); a = Math.abs(a) / (z.w * z.h || 1);
    return a > 0.66 && a < 0.88 && z.w > 40 && z.h > 0.12 * z.w && z.h < 0.6 * z.w && dist(q[0], q[q.length - 1]) < 0.35 * z.w && along(q) > 1.8 * z.w;
  }
  function isRound(q) { var c = toClosed(q); return !!c && c.k === 'ellipse'; }
  /* A circle with a flat ring, or half of one, across its middle. */
  function toBall(strokes) {
    if (strokes.length < 2 || strokes.length > 4) return null;
    for (var i = 0; i < strokes.length; i++) {
      var c = toClosed(strokes[i]); if (!c || c.k !== 'ellipse' || Math.max(c.rx, c.ry) > 1.25 * Math.min(c.rx, c.ry)) continue;
      var r = (c.rx + c.ry) / 2, pts = [].concat.apply([], strokes.filter(function (_, n) { return n !== i; }).map(function (q) { return spread(q, r / 8); })), z = size(pts);
      if (Math.abs(z.b[0] - c.x + r) > 0.2 * r || Math.abs(z.b[2] - c.x - r) > 0.2 * r || Math.abs(z.b[1] + z.b[3] - 2 * c.y) > 0.6 * r) return null;
      for (var e = 0.12; e < 0.56; e += 0.04) if (pts.reduce(function (t, p) { return t + toLines(p, [oval(c.x, c.y, r, e * r, 0, 2 * Math.PI, 24)]); }, 0) / pts.length < 0.07 * r) return { k: 'solid', g: 'sphere', x: c.x, y: c.y, z: r, s: [1], n: 0, u: '' };
      return null;
    }
    return null;
  }
  function read(strokes, o) {
    var Q = strokes.map(pairs).filter(function (q) { return q.length > 1; }), f = null;
    if (!Q.length) return null;
    if (Q.length === 1) { f = toLine(Q[0]) || toClosed(Q[0]); if (f && f.k === 'poly') f = toSolid(Q) || f; }
    if (!f) f = toBox(Q) || toSolid(Q);
    if (!f && Q.length > 1 && Q.length < 6) { /* sides drawn one by one */
      var D = size([].concat.apply([], Q)).D, path = Q[0].slice(), rest = Q.slice(1), hit = true;
      while (rest.length && hit) hit = rest.some(function (r, i) { var e = path[path.length - 1], s = path[0], n = 0.16 * D, a = r[0], b = r[r.length - 1]; if (dist(e, a) < n) path = path.concat(r); else if (dist(e, b) < n) path = path.concat(r.slice().reverse()); else if (dist(s, b) < n) path = r.concat(path); else if (dist(s, a) < n) path = r.slice().reverse().concat(path); else return false; rest.splice(i, 1); return true; });
      if (!rest.length) f = toClosed(path);
    }
    return f ? Object.assign(f, pen(o)) : null;
  }
  /* The lines of a figure, for measuring how close a drawing is to it. */
  function skeleton(f) {
    if (f.k !== 'solid') return outline(f).map(pairs);
    var z = f.z, n = f.s.length, H = (n > 1 ? f.s[n - 1] : 0) * z, t = f.y - H / 2, b = f.y + H / 2, full = 2 * Math.PI, rb = (f.v ? 0 : f.s[0]) * z, rt = (f.g === 'cylinder' || f.v ? f.s[0] : f.g === 'frustum' ? f.s[1] : 0) * z;
    if (f.g === 'sphere') return [oval(f.x, f.y, rb, rb, 0, full, 32), oval(f.x, f.y, rb, rb * 0.28, 0, Math.PI, 12)];
    return [[[f.x - rt, t], [f.x - rb, b]], [[f.x + rt, t], [f.x + rb, b]]].concat(rt ? [oval(f.x, t, rt, rt * 0.28, 0, full, 20)] : [], rb ? [oval(f.x, b, rb, rb * 0.28, 0, Math.PI, 12)] : []);
  }
  /* The shapes a drawing is closest to when read() is not sure, for the teacher to choose from.
     -> up to four [{ name, f: figure over the drawing }], the closest first, or none when it looks like nothing we have. */
  function suggest(strokes, o) {
    var Q = strokes.map(pairs).filter(function (q) { return q.length > 1; }); if (!Q.length || Q.length > 14) return [];
    var z = size([].concat.apply([], Q)), D = z.D; if (D < 140 || Math.min(z.w, z.h) < 0.15 * D) return [];
    if (Q.reduce(function (t, q) { return t + meant(q); }, 0) > 9 * D || Q.length > 3 && Q.filter(function (q) { return size(q).D > 0.3 * D; }).length < 2 || Q.length > 4 && !Q.some(function (q) { return size(q).D > 0.6 * D; })) return []; /* scribble or writing */
    var cx = (z.b[0] + z.b[2]) / 2, cy = (z.b[1] + z.b[3]) / 2, best = {};
    function flip(p) { return [p[1], p[0]]; }
    /* A solid lying on its side is measured lying down, then offered standing up. */
    [0, 1].forEach(function (lying) {
      var w = lying ? z.h : z.w, h = lying ? z.w : z.h, x = lying ? cy : cx, y = lying ? cx : cy, parts = Q.map(function (q) { return spread(lying ? q.map(flip) : q, D / 24); }), pts = [].concat.apply([], parts), all = [];
      function add(name, f) { all.push([name, f]); }
      function poly(name, g, q) { add(name, { k: 'poly', g: g, p: q.reduce(function (a, v) { return a.concat(x + v[0] * w / 2, y + v[1] * h / 2); }, []) }); }
      function solid(g, rad, H, more) { if (H < 0.2 * D) return; var m = Math.max(rad[0], rad[1] || 0, H); add({ cylinder: 'Cylinder', cone: 'Cone', frustum: 'Frustum' }[g], Object.assign({ k: 'solid', g: g, x: x, y: y, z: m, s: rad.concat(H).map(function (v) { return v / m; }), n: 0, u: '' }, more)); }
      var R = w / 2;
      solid('cylinder', [R], h - 0.56 * R); solid('cone', [R], h - 0.28 * R); solid('cone', [R], h - 0.28 * R, { v: 1 });
      [0.4, 0.65].forEach(function (k) { var H = h - 0.28 * R * (1 + k); solid('frustum', [R, R * k], H); solid('frustum', [R * k, R], H); });
      if (!lying) {
        var S = (w + h) / 2, near1 = Math.max(w, h) < 1.5 * Math.min(w, h);
        if (near1) { add('Circle', { k: 'ellipse', x: x, y: y, rx: S / 2, ry: S / 2 }); add('Square', { k: 'poly', g: 'square', p: quad(x, y, S, S, 0) }); add('Sphere', { k: 'solid', g: 'sphere', x: x, y: y, z: S / 2, s: [1], n: 0, u: '' });
          [5, 6].forEach(function (n) { [0, Math.PI / n].forEach(function (t0) { var p = []; for (var i = 0; i < n; i++) p.push(x + S / 2 * Math.cos(t0 - Math.PI / 2 + i * 2 * Math.PI / n), y + S / 2 * Math.sin(t0 - Math.PI / 2 + i * 2 * Math.PI / n)); add(n === 5 ? 'Pentagon' : 'Hexagon', { k: 'poly', g: 'ngon', p: p }); }); }); }
        else add('Oval', { k: 'ellipse', x: x, y: y, rx: w / 2, ry: h / 2 });
        poly('Rectangle', 'rect', [[-1, 1], [1, 1], [1, -1], [-1, -1]]);
        [-1, 1].forEach(function (k) {
          poly('Triangle', 'tri', [[-1, k], [1, k], [0, -k]]); poly('Trapezium', 'quad', [[-1, k], [1, k], [0.5, -k], [-0.5, -k]]); poly('Kite', 'quad', [[0, k], [1, 0.35 * k], [0, -k], [-1, 0.35 * k]]); poly('Parallelogram', 'quad', [[-1, k], [0.5, k], [1, -k], [-0.5, -k]]);
          [-1, 1].forEach(function (c) { poly('Right-angled triangle', 'tri', [[-1, k], [1, k], [c, -k]]); });
        });
        poly('Rhombus', 'quad', [[0, -1], [1, 0], [0, 1], [-1, 0]]);
        [[1, 1, 1], [2, 1, 1], [1, 1, 2]].forEach(function (d, i) { [0.6, -0.6].forEach(function (a) { add(i ? 'Box' : 'Cube', fitBox({ k: 'box', x: x, y: y, z: 1, d: d, a: a, e: 0.38, n: 0, u: '' }, w, h)); }); });
      }
      all.forEach(function (c) {
        var lines = skeleton(c[1]), need = [].concat.apply([], lines.map(function (l) { return spread(l, D / 14); }));
        function mean(a, b) { return a.reduce(function (t, p) { return t + toLines(p, b); }, 0) / a.length / D; }
        var miss = mean(pts, lines) + mean(need, parts) + (lying ? 0.01 : 0) + (c[1].g === 'frustum' ? 0.008 : 0) + (c[1].k === 'box' && Q.length < 3 ? 0.05 : c[1].k === 'solid' && Q.length < 2 ? 0.02 : 0), had = best[c[0]];
        if (!had || miss < had.miss) { var f = c[1]; if (lying) f = Object.assign({}, f, { x: f.y, y: f.x }); best[c[0]] = { name: c[0], miss: miss, f: f }; }
      });
    });
    var list = Object.keys(best).map(function (k) { return best[k]; }).sort(function (a, b) { return a.miss - b.miss; });
    return list.filter(function (c) { return c.miss < 0.092 && c.miss < 2.2 * list[0].miss + 0.02; }).slice(0, 4).map(function (c) {
      var f = Object.assign(c.f, pen(o)), b = bounds(f), k = Math.min(1, (PH - 60) / (b[3] - b[1])); if (k < 1 && f.z) { f.z *= k; b = bounds(f); }
      return { name: c.name, f: move(f, Math.max(20 - b[0], Math.min(PW - 20 - b[2], 0)), Math.max(20 - b[1], Math.min(PH - 20 - b[3], 0))) };
    });
  }
  /* The strokes joined to stroke i, near enough to be one drawing. */
  function joined(strokes, i) {
    var B = strokes.map(function (p) { return bounds({ p: p }); }), heap = [i];
    for (var k = 0; k < heap.length; k++) strokes.forEach(function (_, j) { if (heap.indexOf(j) === -1 && beside(B[heap[k]], B[j])) heap.push(j); });
    return heap.sort(function (a, b) { return a - b; });
  }
  function beside(a, b) { var g = 0.12 * Math.max(a[2] - a[0], a[3] - a[1], b[2] - b[0], b[3] - b[1]) + 6; return a[0] - g < b[2] && b[0] - g < a[2] && a[1] - g < b[3] && b[1] - g < a[3]; }
  /* Everything drawn lately, sorted into figures. strokes: [[x, y, ...], ...] in the order drawn; fresh(i) is true for
     strokes not read yet. -> [{ f: figure, used: [stroke numbers] }]. One drawing never stops another from being read. */
  function sort(strokes, fresh, o) {
    var B = strokes.map(function (p) { return bounds({ p: p }); }), all = strokes.map(function (_, i) { return i; }), out = [], seen = {};
    function touch(a, b) { return beside(B[a], B[b]); }
    function get(list) { return read(list.map(function (i) { return strokes[i]; }), o); }
    all.forEach(function (i) {
      if (seen[i]) return; var heap = [i]; seen[i] = 1;
      for (var k = 0; k < heap.length; k++) all.forEach(function (j) { if (!seen[j] && touch(heap[k], j)) { seen[j] = 1; heap.push(j); } });
      heap.sort(function (a, b) { return a - b; }); var todo = heap.filter(fresh); if (!todo.length) return;
      var f = get(heap); if (f) return out.push({ f: f, used: heap });
      /* not one figure: the longest runs of strokes that are, old ones only together with a new one */
      for (var n = heap.length - 1; n > 0; n--) for (var a = 0; a + n <= heap.length; a++) {
        var run = heap.slice(a, a + n); if (run.indexOf(-1) !== -1 || !run.some(fresh)) continue;
        f = get(run); if (f) { out.push({ f: f, used: run }); run.forEach(function (_, q) { heap[a + q] = -1; }); }
      }
    });
    return out;
  }
  function name(f) {
    if (f.k === 'sci') return IBoardScience.name(f);
    if (f.k === 'box') return f.d[0] === f.d[1] && f.d[1] === f.d[2] ? 'Cube' : 'Box';
    if (f.k === 'ellipse') return f.rx === f.ry ? 'Circle' : 'Oval';
    if (f.k === 'poly') return { tri: 'Triangle', rect: 'Rectangle', square: 'Square', quad: 'Four-sided shape', ngon: f.p.length === 10 ? 'Pentagon' : 'Hexagon' }[f.g];
    if (f.k === 'solid') return { cylinder: 'Cylinder', cone: 'Cone', sphere: 'Sphere', frustum: 'Frustum' }[f.g];
    return { line: 'Line', graph: 'Graph', text: 'Working', table: 'Table', grid: 'Table' }[f.k];
  }

  /* ---------- figures read back from the database ---------- */
  function valid(f) {
    if (f.k === 'sci') return IBoardScience.valid(f);
    function n(v, lo, hi) { return typeof v === 'number' && isFinite(v) && v >= lo && v <= hi; }
    function at() { return n(f.x, -5000, 5000) && n(f.y, -5000, 5000); }
    function texts(t, max) { return Array.isArray(t) && t.length && t.length <= max && t.every(function (l) { return typeof l === 'string' && l.length <= 160; }); }
    function pts(lo, hi) { return Array.isArray(f.p) && f.p.length >= lo && f.p.length <= hi && f.p.length % 2 === 0 && f.p.every(function (v) { return n(v, -5000, 5000); }); }
    if (f.u && !new RegExp('^(' + UNITS + ')$').test(f.u)) return false;
    if (f.s && !(Array.isArray(f.s) && f.s.length <= 4 && f.s.every(function (v) { return n(v, 0, 1e7); }))) return false;
    if (f.k === 'line') return pts(4, 4);
    if (f.k === 'poly') return pts(6, 12) && /^(tri|rect|square|quad|ngon)$/.test(f.g);
    if (f.k === 'ellipse') return at() && n(f.rx, 1, 5000) && n(f.ry, 1, 5000);
    if (f.k === 'box') return at() && n(f.z, 1e-6, 1e6) && Array.isArray(f.d) && f.d.length === 3 && f.d.every(function (v) { return n(v, 1e-6, 1e7); }) && n(f.a, -100, 100) && n(f.e, -2, 2);
    if (f.k === 'solid') return at() && n(f.z, 1e-6, 1e6) && /^(cylinder|cone|sphere|frustum)$/.test(f.g) && Array.isArray(f.s) && f.s.length === ({ sphere: 1, frustum: 3 }[f.g] || 2) && f.s.every(function (v) { return n(v, 1e-6, 1e7); });
    if (f.k === 'text') return at() && n(f.z, 8, 100) && texts(f.t, 40);
    if (f.k === 'grid') return at() && n(f.z, 8, 100) && Array.isArray(f.t) && f.t.length > 0 && f.t.length <= 24 && f.t.every(function (r) { return texts(r, 10) && r.length === f.t[0].length; });
    if (f.k === 'table') return at() && n(f.z, 8, 100) && Array.isArray(f.t) && f.t.length === 2 && texts(f.t[0], 12) && texts(f.t[1], 12) && f.t[0].length === f.t[1].length;
    if (f.k === 'graph') { if (!(at() && n(f.gw, 100, PW * 2) && n(f.gh, 100, PH * 2) && Array.isArray(f.v) && f.v.length === 4 && f.v.every(function (v) { return n(v, -1e9, 1e9); }) && f.v[1] > f.v[0] && f.v[3] > f.v[2])) return false; try { return String(f.q).length <= 500 && curves(f.q).length > 0; } catch (e) { return false; } }
    return false;
  }

  return { fmt: fmt, parse: parse, polyText: polyText, key: key, working: working, view: view, include: include, step: step, values: values, through: through, write: write, sizes: sizes, command: command, resize: resize, outline: outline, sizeText: sizeText, facts: facts, isRight: isRight,
    boxParts: boxParts, bounds: bounds, cell: cell, hits: hits, move: move, scale: scale, place: place, read: read, suggest: suggest, joined: joined, sort: sort, whole: whole, curves: curves, solve: solve, round: round, questions: questions, split: split, letters: letters, roots: roots, factors: factors, at: at, trim: trim, eqs: eqs, dot: dot, sheetFor: sheetFor, sheets: sheets, grid: grid, lay: lay, name: name, valid: valid };
})();
if (typeof module !== 'undefined') module.exports = IBoardMaths;
