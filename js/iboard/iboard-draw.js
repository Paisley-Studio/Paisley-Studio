/* Paisley iBoard: paints one thing from a page's ink, a pen stroke or a maths figure, on a 1600 x 900 canvas.

     IBoardDraw.item(x, thing, t)    t from 0 to 1 plays it in: a curve is traced, working appears line by line */
var IBoardDraw = (function () {
  'use strict';
  var M = IBoardMaths, FONT = 'Quicksand, sans-serif', DARK = '#263331', SOFT = '#6b7f7b';
  function font(x, size, weight) { x.font = (weight || 700) + ' ' + size + 'px ' + FONT; }
  /* Writing with a white edge, so it stays readable over lines. */
  function label(x, t, px, py, size, colour, align) {
    font(x, size); x.textAlign = align || 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
    x.lineWidth = size * 0.3; x.strokeStyle = 'rgba(255,255,255,.92)'; x.strokeText(t, px, py); x.fillStyle = colour; x.fillText(t, px, py);
  }
  function path(x, p, shut) { x.beginPath(); for (var i = 0; i < p.length; i += 2) x[i ? 'lineTo' : 'moveTo'](p[i], p[i + 1]); if (shut) x.closePath(); }
  function ink(x, f) { x.strokeStyle = f.c; x.lineWidth = f.w; x.lineCap = x.lineJoin = 'round'; }
  function unit(f, n) { return M.fmt(n) + (f.u ? ' ' + f.u : ''); }
  /* A length beside the edge a-b, on the side away from the middle m. */
  function beside(x, t, a, b, m, size) {
    var mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, nx = b[1] - a[1], ny = a[0] - b[0], l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
    if (nx * (mx - m[0]) + ny * (my - m[1]) < 0) { nx = -nx; ny = -ny; }
    font(x, size); var gap = size * 0.75 + Math.abs(nx) * x.measureText(t).width / 2;
    label(x, t, mx + nx * gap, my + ny * gap, size, DARK);
  }

  function stroke(x, s) {
    ink(x, s); x.fillStyle = s.c;
    if (s.h) { x.globalAlpha *= 0.32; x.globalCompositeOperation = 'multiply'; }
    var p = s.p; x.beginPath();
    if (p.length === 2) { x.arc(p[0], p[1], s.w / 2, 0, 7); x.fill(); return; }
    x.moveTo(p[0], p[1]);
    for (var i = 2; i < p.length - 2; i += 2) x.quadraticCurveTo(p[i], p[i + 1], (p[i] + p[i + 2]) / 2, (p[i + 1] + p[i + 3]) / 2);
    x.lineTo(p[p.length - 2], p[p.length - 1]); x.stroke();
  }
  function wash(x, f, a) { var was = x.globalAlpha; x.globalAlpha = was * a; x.fillStyle = f.c; x.fill(); x.globalAlpha = was; }
  var KIND = {
    line: function (x, f) { ink(x, f); path(x, f.p); x.stroke(); },
    ellipse: function (x, f) {
      ink(x, f); x.beginPath(); x.ellipse(f.x, f.y, f.rx, f.ry, 0, 0, 7); wash(x, f, 0.08); x.stroke();
      if (!f.s) return;
      x.beginPath(); x.moveTo(f.x, f.y); x.lineTo(f.x + f.rx, f.y); x.lineWidth = Math.max(2, f.w * 0.6); x.stroke(); x.beginPath(); x.arc(f.x, f.y, f.w, 0, 7); x.fillStyle = f.c; x.fill();
      label(x, unit(f, f.s[0]), f.x + f.rx / 2, f.y - 24, 28, DARK);
    },
    poly: function (x, f) {
      var p = f.p, n = p.length / 2, m = [0, 0], i; for (i = 0; i < n; i++) { m[0] += p[2 * i] / n; m[1] += p[2 * i + 1] / n; }
      ink(x, f); path(x, p, true); wash(x, f, 0.08); x.stroke();
      if (!f.s) return;
      if (f.g === 'tri' && M.isRight(f.s)) { var k = 24; path(x, [p[0] + k, p[1], p[0] + k, p[1] - k, p[0], p[1] - k]); x.lineWidth = Math.max(2, f.w * 0.6); x.stroke(); }
      f.s.forEach(function (v, i) { var j = (i + 1) % n; beside(x, unit(f, v), [p[2 * i], p[2 * i + 1]], [p[2 * j], p[2 * j + 1]], m, 28); });
    },
    box: function (x, f) {
      var B = M.boxParts(f), at = function (q) { return [f.x + q[0] * f.z, f.y + q[1] * f.z]; };
      B.F.forEach(function (F) { path(x, F.p.reduce(function (o, q) { return o.concat(at(q)); }, []), true); wash(x, f, [0.2, 0.07, 0.13][F.ax]); });
      [true, false].forEach(function (hidden) {
        ink(x, f); if (hidden) { x.setLineDash([f.w * 1.6 + 5, f.w * 2 + 6]); x.lineWidth = Math.max(1.5, f.w * 0.6); x.globalAlpha *= 0.55; }
        B.E.forEach(function (e) { if (e.hidden === hidden) { path(x, at(e.a).concat(at(e.b))); x.stroke(); } });
        if (hidden) { x.setLineDash([]); x.globalAlpha /= 0.55; }
      });
      if (!f.n) return;
      /* each size once, on the outline: across and deep as low as possible, height on the outside */
      [f.d[0], f.d[2], f.d[1]].forEach(function (v, ax) {
        var e = B.E.filter(function (q) { return q.ax === ax && !q.hidden && q.rim; }).sort(function (a, b) { return ax === 1 ? a.a[0] - b.a[0] : (b.a[1] + b.b[1]) - (a.a[1] + a.b[1]); })[0];
        if (e) beside(x, unit(f, v), at(e.a), at(e.b), [f.x, f.y], 28);
      });
    },
    text: function (x, f, t) {
      font(x, f.z); x.textAlign = 'left'; x.textBaseline = 'middle'; x.fillStyle = f.c;
      f.t.forEach(function (l, i) { if (i < t * f.t.length) x.fillText(l, f.x, f.y + f.z * 1.5 * (i + 0.5)); });
    },
    table: function (x, f, t) {
      var c = M.cell(f), n = f.t[0].length + 1, i;
      x.fillStyle = '#fff'; x.fillRect(f.x, f.y, c[0] * n, c[1] * 2); x.fillStyle = 'rgba(86,190,179,.18)'; x.fillRect(f.x, f.y, c[0], c[1] * 2);
      x.strokeStyle = SOFT; x.lineWidth = 1.5; x.beginPath();
      for (i = 0; i <= n; i++) { x.moveTo(f.x + c[0] * i, f.y); x.lineTo(f.x + c[0] * i, f.y + c[1] * 2); }
      for (i = 0; i < 3; i++) { x.moveTo(f.x, f.y + c[1] * i); x.lineTo(f.x + c[0] * n, f.y + c[1] * i); }
      x.stroke(); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = f.c;
      f.t.forEach(function (row, r) { font(x, f.z, 800); x.fillText('xy'[r], f.x + c[0] / 2, f.y + c[1] * (r + 0.5)); font(x, f.z, 600); row.forEach(function (v, k) { if (!r || k < t * row.length) x.fillText(v, f.x + c[0] * (k + 1.5), f.y + c[1] * (r + 0.5)); }); });
    },
    grid: function (x, f, t) {
      var L = M.lay(f), W = L.w.reduce(function (a, b) { return a + b; }, 0), H = L.h * f.t.length, a = f.x;
      x.fillStyle = '#fff'; x.fillRect(f.x, f.y, W, H); x.fillStyle = '#245F5A'; x.fillRect(f.x, f.y, W, L.h); x.fillStyle = 'rgba(86,190,179,.09)'; for (var r = 2; r < f.t.length; r += 2) x.fillRect(f.x, f.y + L.h * r, W, L.h);
      L.w.forEach(function (w, i) {
        f.t.forEach(function (row, r) { if (r > t * f.t.length) return; font(x, f.z, r && i % 2 && L.w.length === 4 ? 600 : 800); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = r ? (i === L.w.length - 1 && L.w.length === 4 ? '#B8541F' : f.c) : '#fff'; x.fillText(row[i], a + w / 2, f.y + L.h * (r + 0.53)); });
        a += w;
      });
      x.strokeStyle = 'rgba(36,95,90,.38)'; x.lineWidth = 1.4; x.beginPath(); a = f.x; L.w.concat(0).forEach(function (w) { x.moveTo(a, f.y); x.lineTo(a, f.y + H); a += w; }); for (r = 0; r <= f.t.length; r++) { x.moveTo(f.x, f.y + L.h * r); x.lineTo(f.x + W, f.y + L.h * r); } x.stroke();
    },
    /* Two round ends and two sides: an end of no width is the point of a cone. */
    solid: function (x, f) {
      var g = f.g, bare = f.n === 0, last = f.s.length - 1, H = (last ? f.s[last] : 0) * f.z, top = f.y - H / 2, low = f.y + H / 2, thin = Math.max(2, f.w * 0.6);
      var rb = (g === 'cone' && f.v ? 0 : f.s[0]) * f.z, rt = (g === 'cylinder' ? f.s[0] : g === 'frustum' ? f.s[1] : g === 'cone' && f.v ? f.s[0] : 0) * f.z;
      function name(i, letter) { return f.q ? '' : bare ? letter : unit(f, f.s[i]); /* q: a small preview, no letters */ }
      function half(y, r, from, to, dash) { x.beginPath(); x.ellipse(f.x, y, r, r * 0.28, 0, from, to); if (dash) x.setLineDash([9, 9]); x.stroke(); x.setLineDash([]); }
      ink(x, f);
      if (g === 'sphere') { x.beginPath(); x.arc(f.x, f.y, rb, 0, 7); wash(x, f, 0.1); x.stroke(); x.lineWidth = thin; half(f.y, rb, 0, Math.PI); half(f.y, rb, Math.PI, 2 * Math.PI, 1); path(x, [f.x, f.y, f.x + rb, f.y]); x.stroke(); label(x, name(0, 'r'), f.x + rb / 2, f.y - 22, 28, DARK); return; }
      x.beginPath(); x.moveTo(f.x - rt, top); x.lineTo(f.x - rb, low); if (rb) x.ellipse(f.x, low, rb, rb * 0.28, 0, Math.PI, 0, true); x.lineTo(f.x + rt, top);
      wash(x, f, 0.12); x.stroke(); if (rt) { x.beginPath(); x.ellipse(f.x, top, rt, rt * 0.28, 0, 0, 7); wash(x, f, 0.06); x.stroke(); }
      x.lineWidth = thin; if (rb) { half(low, rb, Math.PI, 2 * Math.PI, 1); path(x, [f.x, low, f.x + rb, low]); x.stroke(); }
      if (rt && g !== 'cylinder') { path(x, [f.x, top, f.x + rt, top]); x.stroke(); }
      if (g !== 'cylinder') { x.setLineDash([9, 9]); path(x, [f.x, top, f.x, low]); x.stroke(); x.setLineDash([]); }
      if (rb) label(x, name(0, g === 'frustum' && rb > rt ? 'R' : 'r'), f.x + rb / 2, low - 20, 28, DARK);
      if (rt && g !== 'cylinder') label(x, g === 'frustum' ? name(1, rt > rb ? 'R' : 'r') : name(0, 'r'), f.x + rt / 2, top - rt * 0.28 - 20, 28, DARK);
      if (g === 'cylinder') label(x, name(1, 'h'), f.x + rb + 16, f.y, 28, DARK, 'left'); else label(x, name(last, 'h'), f.x - 14, f.y + H * (rt ? 0 : 0.12), 28, DARK, 'right');
    },
    sci: function (x, f) { IBoardScience.draw(x, f, { font: font, label: label }, typeof performance === 'undefined' ? 0 : performance.now() / 1000); },
    graph: graph
  };

  var MORE = ['#2F6FDE', '#E74C3C', '#1d8b57', '#7B4FD6'];
  /* A curve that is not y = something, such as a circle: the line where F(x, y) changes sign, found square by square. */
  function edge(x, F, v, X, Y) {
    var nx = 150, ny = 120, g = [], i, j; function px(i) { return v[0] + (v[1] - v[0]) * i / nx; } function py(j) { return v[2] + (v[3] - v[2]) * j / ny; }
    for (j = 0; j <= ny; j++) for (i = 0; i <= nx; i++) g.push(F(px(i), py(j)) || 1e-12);
    for (j = 0; j < ny; j++) for (i = 0; i < nx; i++) {
      var c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], on = [];
      for (var k = 0; k < 4; k++) { var a = c[k], b = c[(k + 1) % 4], fa = g[a[1] * (nx + 1) + a[0]], fb = g[b[1] * (nx + 1) + b[0]]; if (fa * fb < 0) { var s = fa / (fa - fb); on.push([X(px(a[0] + (b[0] - a[0]) * s)), Y(py(a[1] + (b[1] - a[1]) * s))]); } }
      for (k = 0; k + 1 < on.length; k += 2) { x.moveTo(on[k][0], on[k][1]); x.lineTo(on[k + 1][0], on[k + 1][1]); }
    }
  }
  function graph(x, f, t) {
    var E = M.curves(f.q), many = E.length > 1, e = E[0], v = f.v, X = function (n) { return f.x + (n - v[0]) / (v[1] - v[0]) * f.gw; }, Y = function (n) { return f.y + f.gh - (n - v[2]) / (v[3] - v[2]) * f.gh; };
    var sx = e.trig && v[1] - v[0] >= 300 ? 90 * Math.max(1, Math.ceil((v[1] - v[0]) / 1080)) : M.step(v[1] - v[0], f.gw / 65), sy = M.step(v[3] - v[2], f.gh / 48), i, n, px, py;
    var ax = Math.max(f.y, Math.min(f.y + f.gh, Y(0))), ay = Math.max(f.x, Math.min(f.x + f.gw, X(0))); /* the axes, kept at the edge when zero is out of view */
    x.fillStyle = '#fff'; x.fillRect(f.x, f.y, f.gw, f.gh);
    x.strokeStyle = 'rgba(38,51,49,.13)'; x.lineWidth = 1.2; x.beginPath();
    for (i = Math.ceil(v[0] / sx - 1e-9); i * sx <= v[1] + sx * 1e-9; i++) { px = X(i * sx); x.moveTo(px, f.y); x.lineTo(px, f.y + f.gh); }
    for (i = Math.ceil(v[2] / sy - 1e-9); i * sy <= v[3] + sy * 1e-9; i++) { py = Y(i * sy); x.moveTo(f.x, py); x.lineTo(f.x + f.gw, py); }
    x.stroke();
    x.strokeStyle = DARK; x.fillStyle = DARK; x.lineWidth = 2.4; path(x, [f.x, ax, f.x + f.gw, ax]); x.stroke(); path(x, [ay, f.y, ay, f.y + f.gh]); x.stroke();
    path(x, [f.x + f.gw + 11, ax, f.x + f.gw - 3, ax - 7, f.x + f.gw - 3, ax + 7], true); x.fill(); path(x, [ay, f.y - 11, ay - 7, f.y + 3, ay + 7, f.y + 3], true); x.fill();
    /* the curve, never joined across a gap such as the one in 1/x */
    x.save(); x.beginPath(); x.rect(f.x, f.y, f.gw, f.gh); x.clip(); ink(x, f);
    var steps = Math.round(f.gw), tall = v[3] - v[2], paint = [f.c].concat(MORE.filter(function (c) { return c !== f.c; }));
    E.forEach(function (e, nth) {
    var last = null; x.strokeStyle = paint[nth]; x.beginPath();
    if (!e.f) { if (e.F && t > 0.15) edge(x, e.F, v, X, Y); x.stroke(); return; }
    for (i = 0; i <= steps * t; i++) {
      n = v[0] + (v[1] - v[0]) * i / steps; var y = e.f(n);
      if (!isFinite(y)) { last = null; continue; }
      var gap = last === null || (last > v[3] && y < v[2]) || (last < v[2] && y > v[3]);
      x[gap ? 'moveTo' : 'lineTo'](X(n), Y(Math.max(v[2] - tall, Math.min(v[3] + tall, y)))); last = y;
    }
    x.stroke();
    });
    /* the points from the table, dropping onto the curve one by one */
    if (f.d) E.forEach(function (e, nth) { var T = M.sheetFor(e, v); if (!T || !e.f) return; T.slice(1).forEach(function (r, i) { var n = Number(r[0].replace('\u2212', '-')), y = e.f(n); if (!isFinite(y) || i > t * T.length) return; x.beginPath(); x.arc(X(n), Y(y), 5.5, 0, 7); x.fillStyle = paint[nth]; x.fill(); x.strokeStyle = '#fff'; x.lineWidth = 2; x.stroke(); }); });
    x.restore();
    for (i = Math.ceil(v[0] / sx - 1e-9); i * sx <= v[1] + sx * 1e-9; i++) if (i) label(x, M.fmt(i * sx), X(i * sx), Math.min(ax + 18, f.y + f.gh - 12), 18, SOFT);
    for (i = Math.ceil(v[2] / sy - 1e-9); i * sy <= v[3] + sy * 1e-9; i++) if (i) { var left = ay - 10 < f.x + 40; label(x, M.fmt(i * sy), left ? ay + 10 : ay - 10, Y(i * sy), 18, SOFT, left ? 'left' : 'right'); }
    label(x, 'x', f.x + f.gw + 22, ax, 24, DARK); label(x, 'y', ay, f.y - 25, 24, DARK);
    E.forEach(function (e, i) { label(x, e.text, f.x + 6 + f.gw * i / E.length, f.y + f.gh + 26, 24, paint[i], 'left'); });
    if (many) { if (f.m && t === 1 && E.length === 2) M.solve(E).pts.forEach(function (p, i, all) { if (p[0] < v[0] || p[0] > v[1] || p[1] < v[2] || p[1] > v[3]) return; x.beginPath(); x.arc(X(p[0]), Y(p[1]), 8, 0, 7); x.fillStyle = '#F0A92E'; x.fill(); x.strokeStyle = DARK; x.lineWidth = 3; x.stroke(); var right = i === all.length - 1 && X(p[0]) < f.x + f.gw - 110 || X(p[0]) < f.x + 100; label(x, M.dot(p), X(p[0]) + (right ? 16 : -16), Y(p[1]) + (right ? 20 : -20), 23, DARK, right ? 'left' : 'right'); }); return; }
    var k = f.m && t === 1 && M.key(e.p); if (!k) return;
    var pts = k.roots.map(function (r) { return [r, 0]; }).concat(k.top ? [k.top] : [], [[0, k.cut]]);
    pts.forEach(function (p, i) {
      if (p[0] < v[0] || p[0] > v[1] || p[1] < v[2] || p[1] > v[3] || pts.some(function (q, j) { return j < i && q[0] === p[0] && q[1] === p[1]; })) return;
      x.beginPath(); x.arc(X(p[0]), Y(p[1]), 7.5, 0, 7); x.fillStyle = '#fff'; x.fill(); x.strokeStyle = f.c; x.lineWidth = 4; x.stroke();
      var up = k.top && p === k.top ? e.p[2] < 0 : !!k.top || p[1] !== 0 || k.cut === 0, right = k.roots.length === 2 && p[1] === 0 ? p[0] === k.roots[1] : k.top ? p[0] >= k.top[0] : (p[1] === 0) === (e.p[1] > 0);
      var flat = k.top && p === k.top; label(x, '(' + M.fmt(p[0]) + ', ' + M.fmt(p[1]) + ')', X(p[0]) + (flat ? 0 : right ? 14 : -14), Y(p[1]) + (up ? -24 : 24), 21, DARK, flat ? 'center' : right ? 'left' : 'right');
    });
  }

  function item(x, s, t) {
    if (t === undefined) t = 1;
    x.save(); if (s.k) { if (t < 1 && !/^(graph|text|table|grid)$/.test(s.k)) x.globalAlpha = 0.15 + 0.85 * t; KIND[s.k](x, s, t); } else stroke(x, s); x.restore();
  }
  /* Graphs go first: they have a white sheet of their own, and writing on them must stay on top. */
  function all(x, list, change) { [true, false].forEach(function (g) { list.forEach(function (s) { if ((s.k === 'graph') === g) { var c = change ? change(s) : s; item(x, c.s || c, c.t); } }); }); }
  /* Every name on a diagram and the part it points to, in page units, so names can become questions. */
  function names(f) {
    var x = document.createElement('canvas').getContext('2d'), list = [], seen = [{}, {}], pass = 0;
    function at(a, b) { var m = x.getTransform(); return [m.a * a + m.c * b + m.e, m.b * a + m.d * b + m.f]; }
    var h = { font: font, label: function (x, t, a, b) { var k = seen[pass]; (k[t] = k[t] || []).push(at(a, b)); }, names: function (x, l) { if (!pass) l.forEach(function (n) { if (/^and /.test(n[0]) && list.length) { list[list.length - 1].t += ' ' + n[0]; return; } var a = at(n[1], n[2]), b = at(n[3], n[4]); list.push({ t: n[0], x: a[0], y: a[1], px: b[0], py: b[1] }); }); } };
    [1, 0].forEach(function (l, i) { pass = i; x.save(); IBoardScience.draw(x, Object.assign({}, f, { l: l, r: 0 }), h, 0); x.restore(); });
    if (!list.length) Object.keys(seen[0]).forEach(function (t) { if (/[a-z]{2}/i.test(t)) seen[0][t].slice((seen[1][t] || []).length).forEach(function (p) { list.push({ t: t, x: p[0], y: p[1] }); }); });
    return list;
  }
  return { item: item, all: all, names: names, label: label, font: function (f) { FONT = f; } };
})();
