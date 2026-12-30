/* =========================================================
   LEARNING RESOURCES BANK: how a question looks
   ---------------------------------------------------------
   The same question drawn two ways: on the page (html, figHtml) and in a branded Paisley Studio PDF.
     BankPaper.html(text)             {a/b} is a fraction, {v:3|-2} a column vector
     BankPaper.figHtml(fig)           the diagram or table of a question
     BankPaper.pdf(spec)              -> Promise<Uint8Array>   spec: { scheme, title, sub, cells, note, questions }
     BankPaper.draw(kit, spec)        the same with the libraries given (functions/test/resource-bank.test.js)
   Figures are written as in functions/bank-packs/*.js. The letterhead matches functions/report-cards.js.
========================================================= */
var BankPaper = (function () {
  'use strict';
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  /* ---------- text: words made of pieces, so a fraction can stand inside a word ---------- */
  function words(t) {
    var out = [], cur = null;
    (String(t || '').match(/\{[^{}]*\}|\s+|[^\s{]+|\{/g) || []).forEach(function (k) {
      if (/^\s/.test(k)) { cur = null; if (k.length > 3) out.push([{ gap: 1 }]); return; }
      if (!cur) { cur = []; out.push(cur); }
      var m = k.match(/^\{v:([^|]*)\|([^}]*)\}$/), i; if (m) return cur.push({ v: [m[1], m[2]] });
      if (/^\{.*\}$/.test(k) && (i = k.indexOf('/')) > 0) return cur.push({ f: [k.slice(1, i), k.slice(i + 1, -1)] });
      cur.push({ s: k });
    });
    return out;
  }
  function html(t) {
    return String(t || '').split('\n').map(function (l) { return words(l).map(function (w) { return w.map(function (p) {
      return p.gap ? '<span class="bp-gap"></span>' : p.f ? '<span class="bp-f"><span>' + esc(p.f[0]) + '</span><span>' + esc(p.f[1]) + '</span></span>' : p.v ? '<span class="bp-v"><span>' + esc(p.v[0]) + '</span><span>' + esc(p.v[1]) + '</span></span>' : esc(p.s);
    }).join(''); }).join(' '); }).join('<br>');
  }

  /* ---------- figures ---------- */
  function ops(fig) { return (fig.d || []).map(function (l) { var p = l.split(' '), k = p[0]; return k === 'T' ? { k: k, n: [+p[1], +p[2]], at: p[3], t: p.slice(4).join(' ') } : { k: k, n: p.slice(1).map(Number) }; }); }
  function path(o) {
    var n = o.n, i, d;
    if (o.k === 'P' || o.k === 'F') { d = 'M ' + n[0] + ' ' + n[1]; for (i = 2; i < n.length; i += 2) d += ' L ' + n[i] + ' ' + n[i + 1]; return d + ' Z'; }
    if (o.k === 'C' || o.k === 'E') { var rx = n[2], ry = o.k === 'C' ? n[2] : n[3], c = 0.5523; return 'M ' + (n[0] - rx) + ' ' + n[1] + ' C ' + [n[0] - rx, n[1] - c * ry, n[0] - c * rx, n[1] - ry, n[0], n[1] - ry].join(' ') + ' C ' + [n[0] + c * rx, n[1] - ry, n[0] + rx, n[1] - c * ry, n[0] + rx, n[1]].join(' ') + ' C ' + [n[0] + rx, n[1] + c * ry, n[0] + c * rx, n[1] + ry, n[0], n[1] + ry].join(' ') + ' C ' + [n[0] - c * rx, n[1] + ry, n[0] - rx, n[1] + c * ry, n[0] - rx, n[1]].join(' ') + ' Z'; }
    if (o.k === 'A') { d = ''; for (i = 0; i <= 36; i++) { var t = (n[3] + (n[4] - n[3]) * i / 36) * Math.PI / 180; d += (i ? ' L ' : 'M ') + (n[0] + n[2] * Math.cos(t)).toFixed(2) + ' ' + (n[1] - n[2] * Math.sin(t)).toFixed(2); } return d; }
    return '';
  }
  function figHtml(fig) {
    if (!fig) return '';
    if (fig.table) return '<div class="bp-tw"><table class="bp-t">' + fig.table.map(function (r) { return '<tr>' + r.split('|').map(function (c, i) { return i ? '<td>' + html(c) + '</td>' : '<th>' + html(c) + '</th>'; }).join('') + '</tr>'; }).join('') + '</table></div>';
    return '<svg class="bp-fig" viewBox="0 0 ' + fig.w + ' ' + fig.h + '" width="' + Math.round(fig.w * 1.35) + '" role="img" aria-label="Diagram for this question">' + ops(fig).map(function (o) {
      var n = o.n;
      if (o.k === 'T') return '<text x="' + n[0] + '" y="' + n[1] + '" text-anchor="' + o.at + '">' + esc(o.t) + '</text>';
      if (o.k === 'O') return '<circle cx="' + n[0] + '" cy="' + n[1] + '" r="2" fill="currentColor"/>';
      if (/[LDGB]/.test(o.k)) return '<line class="' + o.k + '" x1="' + n[0] + '" y1="' + n[1] + '" x2="' + n[2] + '" y2="' + n[3] + '"/>';
      return '<path class="' + o.k + '" d="' + path(o) + '"/>';
    }).join('') + '</svg>';
  }
  var CSS = '.bp-f,.bp-v{display:inline-flex;flex-direction:column;vertical-align:middle;text-align:center;font-size:.86em;line-height:1.2;margin:0 .12em}.bp-f>span:first-child{border-bottom:1.3px solid currentColor;padding:0 .2em 1px}.bp-f>span:last-child{padding:1px .2em 0}.bp-v{border:1.3px solid currentColor;border-width:0 1.3px;border-radius:.6em;padding:0 .35em}.bp-gap{display:inline-block;width:2.5em}.bp-tw{overflow-x:auto;margin:.6rem 0}.bp-t{border-collapse:collapse;font-size:.86rem}.bp-t th,.bp-t td{border:1px solid var(--line,#D5E4E0);padding:.35rem .7rem;text-align:center;min-width:34px}.bp-t th{background:var(--sage,#E5F2EF);text-align:left}.bp-fig{display:block;max-width:100%;height:auto;margin:.6rem 0;color:var(--ink,#263331)}.bp-fig line,.bp-fig path{fill:none;stroke:currentColor;stroke-width:1.2}.bp-fig .G{stroke:#D5E4E0;stroke-width:.6}.bp-fig .D{stroke-dasharray:4 3}.bp-fig .B{stroke:#245F5A;stroke-width:2}.bp-fig .F{fill:#CFE9E4;stroke:#245F5A}.bp-fig text{font:600 9px var(--font,Quicksand),sans-serif;fill:currentColor}';

  /* ---------- the PDF ---------- */
  var OURS = { teal: [85, 191, 179], deep: [36, 95, 90], sage: [229, 242, 239], paper: [241, 249, 247], ink: [38, 51, 49], muted: [90, 110, 106], line: [213, 228, 224], gold: [201, 162, 63], pale: [207, 233, 228], white: [255, 255, 255] };
  var PW = 595.28, PH = 841.89, MX = 38, CW = PW - 2 * MX, FOOT = 46;
  /* A school's two colours become the whole set. The dark one is made dark enough for white words. */
  function hex(c) { var n = parseInt(String(c || '').slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  function mix(a, b, k) { return a.map(function (v, i) { return Math.round(v + (b[i] - v) * k); }); }
  function light(c) { var f = c.map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; }
  function palette(brand) {
    if (!brand) return OURS; var W = [255, 255, 255], deep = hex(brand.main), gold = hex(brand.accent); for (var i = 0; i < 24 && light(deep) > 0.16; i++) deep = mix(deep, [0, 0, 0], 0.08);
    return Object.assign({}, OURS, { deep: deep, teal: mix(deep, W, 0.45), sage: mix(deep, W, 0.89), paper: mix(deep, W, 0.95), line: mix(deep, W, 0.8), pale: mix(deep, W, 0.75), gold: gold });
  }
  async function draw(kit, spec) {
    var C = palette(spec.brand), brand = spec.brand || null, house = brand ? brand.name : 'Paisley Studio';
    var L = kit.PDFLib, doc = await L.PDFDocument.create(); doc.registerFontkit(kit.fontkit);
    var F = { R: await doc.embedFont(kit.fonts.R, { subset: true }), B: await doc.embedFont(kit.fonts.B, { subset: true }), SR: await doc.embedFont(kit.fonts.SR, { subset: true }), SB: await doc.embedFont(kit.fonts.SB, { subset: true }) };
    var has = {}, set = { R: new Set(F.R.getCharacterSet()), B: new Set(F.B.getCharacterSet()) };
    function own(b, ch) { var k = b + ch; if (has[k] === undefined) has[k] = set[b].has(ch.codePointAt(0)); return has[k]; }
    var logo = null; if (brand ? brand.logo : kit.logo) { try { logo = brand ? await (/^data:image\/jpeg/.test(brand.logo) ? doc.embedJpg(brand.logo) : doc.embedPng(brand.logo)) : await doc.embedPng(kit.logo); } catch (e) { logo = null; } }
    function col(c) { return L.rgb(c[0] / 255, c[1] / 255, c[2] / 255); }
    doc.setTitle(spec.title + (spec.scheme ? ' - Marking scheme' : '') + ' - ' + house); doc.setAuthor(house);
    /* Questions cut from an uploaded PDF are pictures. Each is fetched once. */
    var shots = {}, want = []; spec.questions.forEach(function (q) { (q.pics ? (spec.scheme ? (q.apics || []).concat([].concat.apply([], (q.arows || []).map(function (r) { return r.a.concat(r.p); }))) : q.pics) : []).forEach(function (p) { want.push(p); }); });
    for (var wi = 0; wi < want.length; wi += 6) await Promise.all(want.slice(wi, wi + 6).map(async function (p) { if (shots[p.url]) return; var b = new Uint8Array(await kit.image(p.url)); shots[p.url] = b[0] === 0x89 ? await doc.embedPng(b) : await doc.embedJpg(b); }));
    function shot(p, x, w, room) { var k = Math.min(1, w / p.w, room / p.h); page.drawImage(shots[p.url], { x: x, y: y - p.h * k, width: p.w * k, height: p.h * k }); y -= p.h * k; }
    function tall(p, w, room) { return p.h * Math.min(1, w / p.w, room / p.h); }
    /* A line in Quicksand, with the maths symbols it lacks taken from the second font. */
    function runs(t, b) { var o = [], cur = ''; Array.from(String(t == null ? '' : t).replace(/[\u2018\u2019]/g, "'")).forEach(function (ch) { var f = own(b, ch) ? b : 'S' + b; if (!o.length || f !== cur) o.push([f, ch]); else o[o.length - 1][1] += ch; cur = f; }); return o; }
    function wide(t, z, b) { return runs(t, b || 'R').reduce(function (a, r) { return a + F[r[0]].widthOfTextAtSize(r[1], z * (r[0].length > 1 ? 0.92 : 1)); }, 0); }
    function put(t, x, y, z, b, c, at) { b = b || 'R'; if (at) x -= wide(t, z, b) * (at === 'end' ? 1 : 0.5); runs(t, b).forEach(function (r) { var s = z * (r[0].length > 1 ? 0.92 : 1); page.drawText(r[1], { x: x, y: y, size: s, font: F[r[0]], color: col(c || C.ink) }); x += F[r[0]].widthOfTextAtSize(r[1], s); }); return x; }
    function fit(t, z, w, b, min) { while (z > (min || 7) && wide(t, z, b) > w) z -= 0.25; return z; }
    function rect(x, y, w, h, c, o) { page.drawRectangle(Object.assign({ x: x, y: y, width: w, height: h }, c ? { color: col(c) } : {}, o || {})); }
    function rule(x1, y1, x2, y2, c, w, dash) { page.drawLine(Object.assign({ start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness: w || 0.6, color: col(c || C.line) }, dash ? { dashArray: dash } : {})); }

    /* ---------- words into lines ---------- */
    function pieceW(p, z, b) { return p.gap ? z * 2.4 : p.f ? Math.max(wide(p.f[0], z * 0.86, b), wide(p.f[1], z * 0.86, b)) + 5 : p.v ? Math.max(wide(p.v[0], z * 0.9, b), wide(p.v[1], z * 0.9, b)) + 12 : wide(p.s, z, b); }
    function lay(t, z, w, b) {
      var out = [], sp = wide(' ', z, b);
      String(t || '').split('\n').forEach(function (para) {
        var line = { w: 0, it: [], tall: 0 }; out.push(line);
        words(para).forEach(function (wd) {
          var ww = wd.reduce(function (a, p) { return a + pieceW(p, z, b); }, 0), tall = wd.some(function (p) { return p.f || p.v; }) ? 1 : 0;
          if (line.it.length && line.w + sp + ww > w) { line = { w: 0, it: [], tall: 0 }; out.push(line); }
          line.it.push(wd); line.w += (line.it.length > 1 ? sp : 0) + ww; if (tall) line.tall = 1;
        });
      });
      out.forEach(function (l) { l.h = z * (l.tall ? 2.5 : 1.45); }); return { lines: out, h: out.reduce(function (a, l) { return a + l.h; }, 0), z: z, b: b || 'R', sp: sp };
    }
    function show(T, x, top, c) {
      T.lines.forEach(function (l) {
        var y = top - l.h / 2 - T.z * 0.34, cx = x, z = T.z, b = T.b;
        l.it.forEach(function (wd, i) {
          if (i) cx += T.sp;
          wd.forEach(function (p) {
            var pw = pieceW(p, z, b), mid = y + z * 0.32;
            if (p.f) { put(p.f[0], cx + pw / 2, mid + z * 0.3, z * 0.86, b, c, 'middle'); put(p.f[1], cx + pw / 2, mid - z * 0.92, z * 0.86, b, c, 'middle'); rule(cx + 1.5, mid, cx + pw - 1.5, mid, c || C.ink, 0.8); }
            else if (p.v) { put(p.v[0], cx + pw / 2, mid + z * 0.26, z * 0.9, b, c, 'middle'); put(p.v[1], cx + pw / 2, mid - z * 0.92, z * 0.9, b, c, 'middle'); var h = z * 1.12; [[cx + 4, -1], [cx + pw - 4, 1]].forEach(function (s) { page.drawSvgPath('M 0 0 Q ' + 5 * s[1] + ' ' + h + ' 0 ' + 2 * h, { x: s[0], y: mid + h, borderColor: col(c || C.ink), borderWidth: 0.9 }); }); }
            else if (p.s) put(p.s, cx, y, z, b, c);
            cx += pw;
          });
        });
        top -= l.h;
      });
    }

    /* ---------- pages ---------- */
    var page, y, pages = [], what = spec.scheme ? 'MARKING SCHEME' : (spec.head || 'EXAM QUESTIONS');
    function first() {
      page = doc.addPage([PW, PH]); pages.push(page); var H = 124;
      rect(0, PH - H, PW, H, C.deep); page.drawCircle({ x: PW - 54, y: PH - 22, size: 96, color: col(C.teal), opacity: 0.16 }); page.drawCircle({ x: PW - 54, y: PH - 22, size: 66, borderColor: col(C.sage), borderWidth: 0.7, borderOpacity: 0.22 }); page.drawCircle({ x: PW - 182, y: PH - 106, size: 24, color: col(C.teal), opacity: 0.13 });
      rect(0, PH - H - 6, PW, 6, C.teal); rect(0, PH - H - 8, PW, 2, C.gold);
      /* another school's logo stands on white, because we cannot know if it was made for a dark ground */
      var lw = brand && !logo ? -14 : 132; if (brand && logo) rect(MX - 8, PH - H / 2 - 44, lw, 88, C.white); if (logo) { var h = 78, w = Math.min(lw - (brand ? 14 : 0), logo.width / logo.height * h); h = logo.height / logo.width * w; page.drawImage(logo, { x: MX - 8 + (lw - w) / 2, y: PH - H / 2 - h / 2, width: w, height: h }); } else if (!brand) put('PAISLEY STUDIO', MX + 58, PH - H / 2, 11, 'B', C.white, 'middle');
      var x = MX + lw + 14, w1 = PW - MX - x;
      var over = brand ? brand.name : 'PAISLEY STUDIO  |  LEARNING RESOURCES BANK', room = w1 - (spec.scheme ? 110 : 0); put(over, x, PH - 34, fit(over, brand ? 12 : 8, room, 'B', 6), 'B', brand ? C.white : C.teal); put(what, x, PH - 61, 23, 'B', C.white); put(spec.title, x, PH - 82, fit(spec.title, 13, w1, 'B', 8), 'B', C.sage); if (spec.sub) put(spec.sub, x, PH - 99, fit(spec.sub, 9, w1, 'R', 7), 'R', C.sage); if (brand && brand.line) put(brand.line, x, PH - 114, fit(brand.line, 8.5, w1, 'R', 6), 'R', C.sage);
      if (spec.scheme) { var tag = brand ? 'FOR TEACHERS ONLY' : 'FOR TUTORS ONLY', tw = wide(tag, 7.5, 'B') + 16; rect(PW - MX - tw, PH - 40, tw, 15, C.gold); put(tag, PW - MX - tw + 8, PH - 35.3, 7.5, 'B', light(C.gold) > 0.3 ? C.ink : C.white); }
      y = PH - H - 24; var cells = spec.cells || [], n = cells.length || 1, cw = CW / n;
      rect(MX, y - 34, CW, 34, C.paper, { borderColor: col(C.line), borderWidth: 0.8 });
      cells.forEach(function (c, i) { if (i) rule(MX + i * cw, y - 28, MX + i * cw, y - 6); put(c[0].toUpperCase(), MX + i * cw + 9, y - 13, 6.5, 'B', C.muted); put(c[1], MX + i * cw + 9, y - 26, fit(c[1], 9.5, cw - 14, 'B', 6.5), 'B', C.deep); }); y -= 34;
      if (!spec.scheme) { y -= 26; [['Name', 0, 0.62], ['Date', 0.66, 1]].forEach(function (f) { var a = MX + CW * f[1], e = put(f[0], a, y, 9.5, 'B', C.deep); rule(e + 6, y - 2, MX + CW * f[2], y - 2, C.muted, 0.7); }); }
      y -= 14; var note = lay(spec.note || (spec.scheme ? spec.questions.every(function (q) { return q.pics; }) ? 'Give full credit for any other correct answer.' : 'M marks are for a correct method. A marks are for a correct answer and need the method. B marks stand on their own. Give full credit for any other correct method.' : 'Answer all the questions and show your working. The marks for each part are in square brackets.'), 8.8, CW, 'R'); show(note, MX, y, C.muted); y -= note.h + 12;
    }
    function next() {
      page = doc.addPage([PW, PH]); pages.push(page); rect(0, PH - 40, PW, 40, C.deep); rect(0, PH - 43, PW, 3, C.teal);
      var x = MX; if (brand && logo) rect(MX - 4, PH - 37, 56, 34, C.white); if (logo) { var h = 30, w = Math.min(brand ? 52 : 56, logo.width / logo.height * h); h = logo.height / logo.width * w; page.drawImage(logo, { x: MX - 4 + (brand ? (56 - w) / 2 : 0), y: PH - 20 - h / 2, width: w, height: h }); x = MX + 62; }
      put(what, x, PH - 24, 10.5, 'B', C.white); put(spec.title, PW - MX, PH - 24, fit(spec.title, 9, 260, 'B', 7), 'B', C.sage, 'end'); y = PH - 62;
    }
    function need(h) { if (y - h < FOOT + 8) { next(); return true; } return false; }
    function chip(n) { rect(MX, y - 18, 22, 18, C.deep); put(String(n), MX + 11, y - 13, 10, 'B', C.white, 'middle'); }

    function figH(f) { return !f ? 0 : f.table ? f.table.length * 21 + 12 : f.h * 1.2 + 14; }
    function figure(f, x) {
      if (f.table) {
        var R = f.table.map(function (r) { return r.split('|'); }), n = R[0].length, W = R[0].map(function (_, i) { return Math.max(26, Math.max.apply(null, R.map(function (r) { return wide(r[i], 9.5, i ? 'R' : 'B'); })) + 16); }), sum = W.reduce(function (a, b) { return a + b; }, 0), k = Math.min(1, (CW - 30) / sum), top = y - 6;
        R.forEach(function (r, j) { var cx = x; for (var i = 0; i < n; i++) { rect(cx, top - 21, W[i] * k, 21, i ? C.white : C.sage, { borderColor: col(C.muted), borderWidth: 0.6 }); if (i) put(r[i], cx + W[i] * k / 2, top - 14, 9.5 * k, 'R', C.ink, 'middle'); else put(r[i], cx + 7, top - 14, 9.5 * k, 'B', C.deep); cx += W[i] * k; } top -= 21; }); y -= figH(f); return;
      }
      var s = 1.2, t0 = y - 6; ops(f).forEach(function (o) {
        var n = o.n; function X(v) { return x + v * s; } function Y(v) { return t0 - v * s; }
        if (o.k === 'T') return put(o.t, X(n[0]), Y(n[1]), 9.4, 'B', C.ink, o.at === 'start' ? '' : o.at);
        if (o.k === 'O') return page.drawCircle({ x: X(n[0]), y: Y(n[1]), size: 2.2, color: col(C.ink) });
        if (/[LDGB]/.test(o.k)) return rule(X(n[0]), Y(n[1]), X(n[2]), Y(n[3]), o.k === 'G' ? C.line : o.k === 'B' ? C.deep : C.ink, o.k === 'G' ? 0.5 : o.k === 'B' ? 1.8 : 1, o.k === 'D' ? [4, 3] : null);
        page.drawSvgPath(path(o), Object.assign({ x: x, y: t0, scale: s, borderColor: col(o.k === 'F' ? C.deep : C.ink), borderWidth: 1 }, o.k === 'F' ? { color: col(C.pale) } : {}));
      }); y -= figH(f);
    }

    var IN = MX + 32, IW = CW - 32, Z = 10.8;
    function letter(q, i) { return q.parts.length > 1 ? '(' + 'abcdefgh'[i] + ')' : ''; }
    function questions() {
      var ROOM = PH - 62 - FOOT - 24;
      spec.questions.forEach(function (q, qi) {
        if (q.pics) {
          q.pics.forEach(function (p, i) { need(tall(p, IW, ROOM) + (i === q.pics.length - 1 && q.source ? 14 : 0)); if (!i) chip(qi + 1); shot(p, IN, IW, ROOM); y -= 4; });
          if (q.source) { put('From ' + q.source, IN, y - 8, 7.5, 'R', C.muted); y -= 12; } if (q.room > 24) y -= Math.max(0, Math.min(q.room, y - FOOT - 10)); y -= 8; if (qi < spec.questions.length - 1 && y > FOOT + 60) { rule(MX, y, PW - MX, y); y -= 14; } return;
        }
        var stem = q.stem ? lay(q.stem, Z, IW, 'R') : null, P = q.parts.map(function (p, i) { var x = letter(q, i) ? 22 : 0, T = lay(p.t, Z, IW - x, 'R'), room = /^(On graph paper|Complete the table)/.test(p.t) ? 8 : /Draw a tree/.test(p.t) ? 130 : 12 + p.m * 19; return { x: x, T: T, room: room, h: T.h + room + 24 }; });
        need((stem ? stem.h : 0) + figH(q.fig) + P[0].h + 6); chip(qi + 1);
        if (stem) { show(stem, IN, y, C.ink); y -= stem.h + 3; } if (q.fig) figure(q.fig, IN); if (stem || q.fig) y -= 3;
        P.forEach(function (p, i) {
          if (i) need(p.h); if (p.x) put(letter(q, i), IN, y - p.T.lines[0].h / 2 - Z * 0.34, Z, 'B', C.deep); show(p.T, IN + p.x, y, C.ink); y -= p.T.h + p.room + 12;
          var mk = '[' + q.parts[i].m + ']', mw = wide(mk, 10, 'B'); put(mk, PW - MX, y, 10, 'B', C.deep, 'end'); if (p.room > 10) rule(PW - MX - mw - 190, y - 1, PW - MX - mw - 8, y - 1, C.muted, 0.7, [1.2, 2.4]); y -= 12;
        });
        y -= 8; if (qi < spec.questions.length - 1 && y > FOOT + 60) { rule(MX, y, PW - MX, y); y -= 14; }
      });
      if (y < FOOT + 40) next(); put('END OF QUESTIONS', PW / 2, y - 16, 8, 'B', C.muted, 'middle');
    }
    function scheme() {
      var A = MX + 62, AW = 176, K = A + AW + 6, KW = 40, G = K + KW + 6, GW = PW - MX - 6 - G, V = [MX, A - 6, K, K + KW, PW - MX];
      function grid(h) { for (var i = 0; i < 5; i++) rule(V[i], y, V[i], y - h, C.muted, 0.6); rule(MX, y - h, PW - MX, y - h, C.muted, 0.6); }
      function head() { rect(MX, y - 22, CW, 22, C.sage); rule(MX, y, PW - MX, y, C.muted, 0.6); [['Question', 0], ['Answer', 1], ['Marks', 2], ['Partial marks', 3]].forEach(function (c) { put(c[0], (V[c[1]] + V[c[1] + 1]) / 2, y - 14.5, 8.8, 'B', C.deep, 'middle'); }); grid(22); y -= 22; }
      head();
      spec.questions.forEach(function (q, qi) {
        if (q.pics) {
          var many = q.arows && q.arows.length, L = q.apics || [], RM = PH - 62 - FOOT - 60;
          if (many) { q.arows.forEach(function (r, i) {
            function size(P, w) { return P.reduce(function (a, p) { return a + tall(p, w, RM / 2) + 3; }, 0); } var h = Math.max(20, size(r.a, AW - 4), size(r.p, GW - 2)) + 10; if (y - h < FOOT + 8) { next(); head(); } var t0 = y;
            if (!r.more) put(String(qi + 1) + r.l, (V[0] + V[1]) / 2, y - 16, 9.6, 'B', C.deep, 'middle'); if (r.k || r.m) put(String(r.k || r.m), (V[2] + V[3]) / 2, y - 16, 9.6, 'B', C.deep, 'middle');
            y = t0 - 5; r.a.forEach(function (p) { shot(p, A, AW - 4, RM / 2); y -= 3; }); y = t0 - 5; r.p.forEach(function (p) { shot(p, G, GW - 2, RM / 2); y -= 3; }); y = t0; grid(h); y = t0 - h;
          }); return; }
          (L.length ? L : [null]).forEach(function (p, i) {
            var W = PW - MX - 8 - A, h = (p ? tall(p, W, RM) : 14) + 13; if (y - h < FOOT + 8) { next(); head(); } var t0 = y; if (!i) put(String(qi + 1) + (q.parts[0].m ? '  [' + q.parts[0].m + ']' : ''), (V[0] + V[1]) / 2, y - 16.4, 9.6, 'B', C.deep, 'middle');
            y -= 6; if (p) shot(p, A, W, RM); else put('No marking scheme was uploaded for this question.', A, y - 10, 9.2, 'R', C.muted); y = t0; [V[0], V[1], V[4]].forEach(function (x) { rule(x, t0, x, t0 - h, C.muted, 0.6); }); y = t0 - h; rule(MX, y, PW - MX, y, C.muted, 0.6);
          }); return;
        }
        q.parts.forEach(function (p, i) {
          var ans = lay(p.a, 9.8, AW, 'B'), rows = p.s.map(function (l) { return { m: l.slice(0, 2), T: lay(l.slice(3), 9.2, GW - 22, 'R') }; }), h = Math.max(ans.h, rows.reduce(function (a, r) { return a + r.T.h; }, 0)) + 13;
          if (y - h < FOOT + 8) { next(); head(); }
          var t = y - 6; put(String(qi + 1) + letter(q, i), (V[0] + V[1]) / 2, t - 10.4, 9.6, 'B', C.deep, 'middle');
          show(ans, A, t, C.ink); rows.forEach(function (r) { put(r.m, G, t - r.T.lines[0].h / 2 - 3.1, 9, 'B', C.deep); show(r.T, G + 22, t, C.ink); t -= r.T.h; });
          put(String(p.m), (V[2] + V[3]) / 2, y - 16.4, 9.6, 'B', C.deep, 'middle'); grid(h); y -= h;
        });
      });
      need(28); rect(MX, y - 24, CW, 24, C.sage); put('Total', A, y - 16, 10, 'B', C.deep); put(String(total(spec.questions)), (V[2] + V[3]) / 2, y - 16, 11, 'B', C.deep, 'middle');
    }
    first(); if (spec.scheme) scheme(); else questions();
    pages.forEach(function (p, i) { page = p; rule(MX, 34, PW - MX, 34); put((brand ? [brand.name, brand.contact].filter(Boolean).join('  |  ') : 'Paisley Studio  |  paisleystudio.online') + (spec.scheme ? '  |  Do not share with students' : ''), MX, 21, 7.5, 'R', C.muted); put('Page ' + (i + 1) + ' of ' + pages.length, PW - MX, 21, 7.5, 'B', C.muted, 'end'); });
    return doc.save();
  }
  function total(Q) { return Q.reduce(function (a, q) { return a + q.parts.reduce(function (b, p) { return b + p.m; }, 0); }, 0); }

  /* ---------- in the browser: the libraries and fonts load the first time a PDF is made ---------- */
  function image(url) {
    return fetch(url).then(function (r) { if (!r.ok) throw new Error('A question picture could not be loaded.'); return r.arrayBuffer(); }).catch(function () {
      /* the browser may not read storage files directly: the server hands the same file over, to staff only */
      return firebase.functions().httpsCallable('fetchWorkFile')({ url: url }).then(function (r) { var b = atob((r.data && r.data.data) || ''), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); if (!u.length) throw 0; return u.buffer; }).catch(function () { throw new Error('A question picture could not be loaded. Check your connection and try again.'); });
    });
  }
  var kitP = null;
  function script(src) { return new Promise(function (ok, no) { var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = function () { no(new Error('The PDF maker did not load. Check your connection and try again.')); }; document.head.appendChild(s); }); }
  function kit() {
    if (!kitP) kitP = (async function () {
      if (!window.PDFLib) await script('https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js'); if (!window.fontkit) await script(HERE + 'bank/fontkit.umd.min.js');
      function get(u) { return fetch(u).then(function (r) { if (!r.ok) throw new Error('The PDF fonts did not load. Try again.'); return r.arrayBuffer(); }); }
      var f = await Promise.all(['Quicksand-Regular', 'Quicksand-Bold', 'Symbols-Regular', 'Symbols-Bold'].map(function (n) { return get(HERE + 'bank/' + n + '.ttf'); })), logo = await get(new URL('../../img/paisley-logo-clear.png', HERE).href).catch(function () { return null; });
      return { PDFLib: window.PDFLib, fontkit: window.fontkit, fonts: { R: f[0], B: f[1], SR: f[2], SB: f[3] }, logo: logo, image: image };
    })().catch(function (e) { kitP = null; throw e; });
    return kitP;
  }
  var HERE = (function () { try { return new URL('./', document.currentScript.src).href; } catch (e) { return '/js/classroom/'; } })();
  return { palette: palette, setImage: function (fn) { image = fn; kitP = null; }, html: html, figHtml: figHtml, css: CSS, draw: draw, total: total, pdf: function (spec) { return kit().then(function (k) { return draw(k, spec); }); } };
})();
if (typeof module !== 'undefined') module.exports = BankPaper;
