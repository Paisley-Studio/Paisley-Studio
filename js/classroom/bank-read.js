/* =========================================================
   LEARNING RESOURCES BANK: reading a PDF of questions
   ---------------------------------------------------------
   No page in it, so node can test it (functions/test/bank-read.test.js).
     find(pages, answers)   pages: [{ w, h, items: [{ s, x, y, w, h }], rules }] in points, y down from the top of the page.
                            -> { qs: [{ n, marks, text, parts: [{ page, y0, y1 }], hide: [{ page, x, y, w, h }], box }], turn }
     split(pages, q)        a question by its parts: [{ l: '' | '(a)' | '(b)', m: marks, text, parts }]. '' is what comes before (a),
                            with its diagram.
     header(page)           the "Question | Answer | Marks | Partial Marks" line of a marking scheme table, or null
     table(pages)           a marking scheme read from that table only. rules: { h: [y], v: [x] } are its ruled lines.
                            -> [{ n, marks, text, rows: [{ l, m, t, a: [cut], p: [cut] }] }]   cut: { page, x0, x1, y0, y1 }
                            answers: true for a marking scheme, where "1(a)", "1(b)" and "2" start the rows.
                            turn: { page, y } where a marking scheme starts in the same file, or null.
     topic(subjectId, text) the topic its words point to, or ''
     terms(query)           the words to look for: "human body" also finds heart, lungs and kidneys
     match(text, query)     how well a question fits a search, 0 when it does not
   A question starts at a number in the left margin that carries on counting: 1, 2, 3. Numbers inside
   tables and sums are ignored because they stand somewhere else or break the count.
========================================================= */
var BankRead = (function () {
  'use strict';

  /* ---------- pieces of text into lines ---------- */
  function lines(page, p) {
    var L = [];
    page.items.filter(function (i) { return i.s && i.s.trim(); }).sort(function (a, b) { return a.y - b.y || a.x - b.x; }).forEach(function (i) {
      var mid = i.y + i.h / 2, l = L.filter(function (k) { return Math.abs(k.mid - mid) < Math.max(3, 0.45 * Math.min(k.h, i.h)); })[0];
      if (!l) { l = { page: p, mid: mid, y: i.y, h: i.h, it: [] }; L.push(l); } l.it.push(i); l.y = Math.min(l.y, i.y); l.h = Math.max(l.h, i.h);
    });
    L.forEach(function (l) {
      l.it.sort(function (a, b) { return a.x - b.x; }); l.x = l.it[0].x; l.end = l.y + l.h; var end = null;
      l.s = l.it.map(function (i) { var gap = end !== null && i.x - end > 0.18 * i.h; end = i.x + i.w; return (gap ? ' ' : '') + i.s; }).join('').replace(/\s+/g, ' ').trim();
    });
    return L.sort(function (a, b) { return a.y - b.y; });
  }
  /* What exam papers print around the questions */
  var NOISE = /^(\u00a9|\(c\)\s*(copyright|[a-z&. ]{2,40}\d{4}|\d{4})\b|copyright\b)|all rights reserved|\[?turn over\b|^blank page$|do not write (in|on|outside)|^\*[\s\d]+\*$|^questions? \d+( and \d+)? (is|are|starts?|begins?|continues?) |^\(?total (for|marks for) question|^permission to reproduce|every reasonable effort has been made|to avoid the issue of disclosure|copyright (holders|acknowledgements|material)|^(additional|extra) page|^continue (your answer|on)|^end of (questions?|paper|examination)/i;
  /* The same words at the top or bottom of many pages, page numbers and copyright lines are not part of a question. */
  function furniture(all, pages) {
    var seen = {}; function key(l) { return l.s.toLowerCase().replace(/\d+/g, '#').replace(/\s+/g, ' '); } function edge(l) { var h = pages[l.page].h; return l.y < 0.12 * h || l.end > 0.9 * h; }
    all.forEach(function (l) { if (edge(l)) { var k = key(l); (seen[k] = seen[k] || {})[l.page] = 1; } });
    all.forEach(function (l) {
      var k = key(l), n = Object.keys(seen[k] || {}).length;
      l.off = edge(l) && (n >= 2 && n >= 0.3 * pages.length && k.length > 1 && !/^#[.)]?$/.test(k) || (l.end > 0.9 * pages[l.page].h || l.y < 0.07 * pages[l.page].h) && /^(page )?#( (of|\/) #)?$/.test(k)) || edge(l) && /\bpage \d+\b/i.test(l.s) || NOISE.test(l.s) && l.s.length < 220;
    });
  }

  /* ---------- the numbers questions start with ---------- */
  function starter(l, answers) {
    var m = l.s.match(/^(?:question|ques|q)\s*\.?\s*(\d{1,3})\b\s*[.):]?/i); if (m) return { n: +m[1], sure: 2, len: m[0].length };
    m = l.s.match(answers ? /^(\d{1,3})\s*[.)]?\s*(?=$|\s|\(?[a-h]\)|\(|[a-h]\b)/ : /^(\d{1,3})\s*([.)])(?!\d)/); if (m) return { n: +m[1], sure: answers ? 1 : 2, len: m[0].length };
    m = l.s.match(/^(\d{1,3})(?=\s|$)/); if (!m) return null;
    /* a bare number only counts when it stands apart from what follows, or alone */
    var a = l.it[0], b = l.it[1]; if (/^\d{1,3}$/.test(a.s.trim()) && (!b || b.x - (a.x + a.w) > 0.5 * a.h)) return { n: +m[1], sure: 1, len: m[0].length };
    return null;
  }
  /* The longest count that goes up by one, standing in one column at the left. A marking scheme may repeat a number (1(a), 1(b)) and miss one. */
  function chain(L, pages, answers) {
    /* nothing of a question stands to the left of its number, so a number further in is a table, a graph or a sum */
    var xs = L.filter(function (l) { return !l.off && l.s.length > 1 || starter(l, answers); }).map(function (l) { return l.x; }).sort(function (a, b) { return a - b; }), edge = xs.length ? xs[Math.floor(xs.length * 0.04)] : 0;
    var strict = count1(L.filter(function (l) { return l.x < edge + 20; }), pages, answers); return strict.length > 1 || strict.length && L.length < 40 ? strict : count1(L, pages, answers);
  }
  function count1(L, pages, answers) {
    var C = L.filter(function (l) { return !l.off; }).map(function (l) { var s = starter(l, answers); return s && s.n > 0 && s.n < 400 && l.x < 0.42 * pages[l.page].w ? { l: l, n: s.n, sure: s.sure, len: s.len } : null; }).filter(Boolean), best = [];
    C.forEach(function (c0) {
      if (best.some(function (k) { return k === c0; })) return; var col = C.filter(function (c) { return Math.abs(c.l.x - c0.l.x) < 14 || Math.abs(c.l.x + width(c) - c0.l.x - width(c0)) < 6; }), out = [], cur = null;
      col.slice(col.indexOf(c0)).forEach(function (c) { if (cur === null || c.n === cur + 1 || c.n > cur && c.n <= cur + (answers ? 3 : 2) && !col.some(function (z) { return z.n === cur + 1 && C.indexOf(z) > C.indexOf(c0) && C.indexOf(z) < C.indexOf(c) + 40 && C.indexOf(z) > C.indexOf(out[out.length - 1]); })) { out.push(c); cur = c.n; } });
      var score = out.length + 0.1 * out.reduce(function (a, c) { return a + c.sure; }, 0) - (c0.n > 1 ? 1.5 : 0) + spread(out); if (out.length && score > (best.score || 0)) { best = out; best.score = score; }
    });
    return best;
  }
  /* Where the old number stands on the page, so the new paper can count for itself. */
  /* Questions fill a paper. The numbered instructions on its cover, or the notes at its end, stand close together with no marks. */
  function spread(out) { if (out.length < 2) return 0; var a = out[0].l, b = out[out.length - 1].l, tall = (b.page - a.page) * 800 + b.y - a.y; return Math.min(2, tall / out.length / 60) - (tall / (out.length - 1) < 34 ? out.length * 0.6 : 0); }
  function hidden(l, len, out) {
    var left = l.s.slice(0, len).replace(/\s/g, '').length; l.it.some(function (i) { var s = i.s.replace(/\s/g, '').length; if (left <= 0) return true; var part = Math.min(1, left / Math.max(1, s)); out.push({ page: l.page, x: i.x - 1.5, y: i.y - 1, w: i.w * part + (part === 1 ? 3 : 1.5), h: i.h + 2 }); left -= s; return false; });
  }
  function inPart(pages, p) { return lines(pages[p.page], p.page).filter(function (l) { return l.mid >= p.y0 && l.mid <= p.y1 && !(pages[p.page].skip || []).some(function (k) { return l.mid > k.y && l.mid < k.y + k.h && l.x >= k.x - 1; }); }); }

  /* ---------- (a), (b), (c) ---------- */
  function split(pages, q) {
    var L = [].concat.apply([], q.parts.map(function (p) { return inPart(pages, p); })), want = 0, at = [], col = null;
    L.forEach(function (l, i) {
      var t = l.s, x = l.x; if (!i) { var num = t.match(/^(?:question\s*)?\d{1,3}\s*[.):]?\s+(?=\(a\))/i); if (num) { t = t.slice(num[0].length); var a = l.it.filter(function (k) { return /^\(?a\)/.test(k.s.trim()); })[0]; x = a ? a.x : null; } }
      var m = t.match(/^\(([a-h])\)/); if (!m || m[1] !== 'abcdefgh'[want] || (col !== null && x !== null && Math.abs(x - col) > 16)) return; at.push({ i: i, l: '(' + m[1] + ')' }); if (col === null) col = x; want++;
    });
    if (at.length < 2) return [{ l: '', m: marksOf(textIn(pages, q.parts)), text: '', parts: q.parts }];
    var cutAt = at.map(function (a) { return { l: a.l, page: L[a.i].page, y: a.i ? L[a.i].y - 5 : q.parts[0].y0 }; }), out = [], from = { page: q.parts[0].page, y: q.parts[0].y0 };
    function piece(a, b) { return q.parts.map(function (p) { var y0 = p.page === a.page ? Math.max(p.y0, a.y) : p.y0, y1 = b && p.page === b.page ? Math.min(p.y1, b.y) : p.y1; return p.page < a.page || b && p.page > b.page || y1 - y0 < 8 ? null : { page: p.page, y0: y0, y1: y1 }; }).filter(Boolean); }
    if (at[0].i > 0) out.push({ l: '', parts: piece(from, cutAt[0]) }); cutAt.forEach(function (c, k) { out.push({ l: c.l, parts: piece(c, cutAt[k + 1]) }); });
    out.forEach(function (o) { if (o.parts.length > 1) o.parts = o.parts.filter(function (p) { return p.y1 - p.y0 > 50 || inPart(pages, p).length; }); });
    return out.filter(function (o) { return o.parts.length; }).map(function (o) { o.text = textIn(pages, o.parts); o.m = marksOf(o.text); return o; });
  }

  /* ---------- a marking scheme table ----------
     The numbers lead: 1, 2, 3(a), 3(b) in the Question column start the rows, and a mark such as M1 or A1 on its own
     starts another row of the same question. Ruled lines, when they can be seen, only make the edges exact. */
  /* A PDF may store one word in pieces ("Q" and "uestion"). Pieces that nearly touch are one cell. */
  function cellsOf(l) {
    var out = [], c = null; l.it.forEach(function (i) { var gap = c ? i.x - c.x1 : 0; if (!c || gap > 0.9 * i.h) { c = { s: '', x0: i.x, x1: i.x }; out.push(c); } else if (gap > 0.18 * i.h) c.s += ' '; c.s += i.s; c.x1 = Math.max(c.x1, i.x + i.w); });
    out.forEach(function (k) { k.s = k.s.replace(/\s+/g, ' ').trim(); }); return out.filter(function (k) { return k.s; });
  }
  function header(page) {
    return lines(page, 0).map(function (l) {
      var C = cellsOf(l); function cell(rx) { return C.filter(function (k) { return rx.test(k.s); })[0]; }
      var q = cell(/^(question( number)?|qu?\.?|q\.? ?no\.?|no\.?|number)$/i), a = cell(/^((expected |correct )?answers?|scheme|working|acceptable answers?)$/i), m = cell(/^(max(imum)? )?marks?$/i), p = cell(/^(partial marks?|(additional )?guidance|notes|comments?|part marks?)$/i);
      if (!q || !a || !m || q.x0 > a.x0 || a.x0 > m.x0) return null; if (p && p.x0 < m.x0) p = null; function mid(k) { return (k.x0 + k.x1) / 2; }
      return { y: l.y, end: l.end, mid: l.mid, q: mid(q), a: mid(a), m: mid(m), p: p ? mid(p) : null, qx: q.x1, mx: [m.x0, m.x1] };
    }).filter(Boolean)[0] || null;
  }
  var ROMAN = /^\((i|ii|iii|iv|v|vi|vii|viii|ix|x)\)$/;
  /* "3(a)(ii)", "3aii", "(b)" -> { n, p: ['a', 'ii'] } */
  function label(t) {
    t = String(t || '').replace(/\s+/g, '').replace(/[.:]+$/, ''); var m = t.match(/^(?:question|q)?(\d{1,3})?((?:\((?:[a-h]|[ivx]+)\))*|[a-h](?:\(?[ivx]+\)?)?)$/i); if (!m || !m[1] && !m[2]) return null;
    var parts = (m[2] || '').toLowerCase().replace(/^([a-h])\(?([ivx]*)\)?$/, function (z, a, b) { return '(' + a + ')' + (b ? '(' + b + ')' : ''); }); return { n: m[1] ? +m[1] : null, p: parts.match(/\([a-z]+\)/g) || [] };
  }
  function table(pages) {
    var qs = [], cur = null, row = null, last = null;
    pages.forEach(function (page, pi) {
      var own = header(page), R = page.rules, H = own || (last && R && R.same ? Object.assign({}, last, { mid: 0, end: R.h[0] || 0, y: 0 }) : null); if (!H) return; last = H;
      var foot = 0.93 * page.h, L = lines(page, pi); L.forEach(function (l) { if (l.y > 0.8 * page.h && (NOISE.test(l.s) || /^page \d+|\bpage \d+ of \d+/i.test(l.s))) foot = Math.min(foot, l.y - 2); });
      var it = page.items.filter(function (i) { return i.s && i.s.trim() && i.y + i.h / 2 > H.end && i.y + i.h / 2 < foot; }), v = R && R.v || [];
      /* columns: the ruled lines around each heading, or the gaps in the text */
      function around(x, lo, hi) { var a = v.filter(function (k) { return k < x; }).pop(), b = v.filter(function (k) { return k > x; })[0]; return [a === undefined ? lo : a, b === undefined ? hi : b]; }
      var names = it.filter(function (i) { return i.x + i.w < H.a && i.x + i.w / 2 < (H.q + H.a) / 2 && Math.abs(i.x + i.w / 2 - H.q) < 34; }), edge = names.filter(function (i) { return /^[\d()a-hivx. ]+$/i.test(i.s) && Math.abs(i.x + i.w / 2 - H.q) < 14; }).reduce(function (a, i) { return Math.max(a, i.x + i.w); }, H.qx);
      var Q = around(H.q, Math.max(0, H.q - 45), edge + 3), M = around(H.m, H.mx[0] - 5, H.mx[1] + 6), A = [Q[1], M[0]], P = H.p === null ? null : [M[1], around(H.p, M[1], page.w * 0.95)[1]]; if (!(Q[1] < H.a && M[0] > H.a)) return;
      function words(c, y0, y1) { return it.filter(function (i) { var x = i.x + i.w / 2, y = i.y + i.h / 2; return x > c[0] && x < c[1] && y >= y0 && y < y1; }); }
      function say(c, y0, y1) { return lines({ items: words(c, y0, y1) }, pi).map(function (l) { return l.s; }).join('\n').trim(); }
      /* where rows start */
      var at = []; lines({ items: words(Q, 0, foot) }, pi).forEach(function (l) { var k = label(l.s); if (k) at.push({ y: l.y, k: k }); });
      lines({ items: words(M, 0, foot) }, pi).forEach(function (l) { var t = l.s.replace(/\s+/g, ''); if (!/^([MABCSE]{0,2}\d{1,2})(dep|ft|cao)?$/i.test(t)) return; var o = at.filter(function (z) { return Math.abs(z.y - l.y) < 9; })[0]; if (o) o.m = t; else at.push({ y: l.y, m: t }); });
      at.sort(function (a, b) { return a.y - b.y; }); if (!at.length) return;
      var hl = (R && R.h || []).filter(function (y) { return y > H.mid; }); at.forEach(function (z, i) { var near = hl.filter(function (y) { return y <= z.y + 4 && y > z.y - 26 && (!i || y > at[i - 1].y + 6); }).pop(); z.y0 = near === undefined ? z.y - 5 : near; z.ruled = near !== undefined; });
      var bottom = it.reduce(function (a, i) { return Math.max(a, i.x + i.w / 2 > Q[0] ? i.y + i.h : 0); }, 0) + 4, end = hl.filter(function (y) { return y > at[at.length - 1].y0 + 8; }).pop(); if (end === undefined) end = Math.min(foot, bottom);
      at.forEach(function (z, i) {
        var y0 = z.y0, y1 = i + 1 < at.length ? at[i + 1].y0 : end, k = z.k; if (y1 - y0 < 7) return; function cut(c) { return { page: pi, x0: c[0], x1: c[1], y0: y0, y1: y1 }; }
        if (k) {
          if (k.n !== null) { if (cur && (k.n < cur.n || k.n > cur.n + 4)) return; if (!cur || cur.n !== k.n) { cur = { n: k.n, rows: [] }; qs.push(cur); row = null; } }
          /* "(b)" or "(ii)" alone goes on from the row above */
          else if (cur && k.p.length === 1 && ROMAN.test(k.p[0]) && row && row.l && !(k.p[0] === '(i)' && /\(h\)$/.test(row.l))) k.p = [row.l.match(/^\([a-z]\)/) ? row.l.match(/^\([a-z]\)/)[0] : '', k.p[0]].filter(Boolean);
        }
        if (!cur) return; var a = say(A, y0, y1), p = P ? say(P, y0, y1) : '', m = z.m ? +z.m.match(/\d{1,2}/)[0] : 0, more = !k; row = { l: k ? k.p.join('') : row ? row.l : '', m: m, k: z.m || '', more: more, t: [a, p].filter(Boolean).join('\n'), a: [cut(A)], p: P && p ? [cut(P)] : [] }; cur.rows.push(row);
      });
    });
    return qs.map(function (q) { q.marks = q.rows.reduce(function (s, r) { return s + r.m; }, 0); q.text = q.rows.map(function (r) { return [r.more ? '' : r.l, r.t].filter(Boolean).join(' '); }).join('\n'); return q; });
  }
  /* Does the scheme answer the same letters, for the same marks, as the question asks? '' when it does. */
  function agree(parts, q) {
    var ask = parts.filter(function (b) { return b.l; }), have = {}; q.rows.forEach(function (r) { var l = (r.l.match(/^\([a-h]\)/) || [''])[0]; have[l] = (have[l] || 0) + r.m; });
    var no = ask.filter(function (b) { return have[b.l] === undefined; }).map(function (b) { return b.l; }), extra = Object.keys(have).filter(function (l) { return l && !ask.some(function (b) { return b.l === l; }); }), off = ask.filter(function (b) { return b.m && have[b.l] && b.m !== have[b.l]; }).map(function (b) { return b.l; });
    if (no.length && have[''] === undefined) return 'No answer for ' + no.join(', '); if (extra.length) return 'The scheme has ' + extra.join(', ') + ' but the question does not'; if (off.length) return 'Marks differ for ' + off.join(', '); return '';
  }
  /* The words inside part of a page, after a cut by hand. */
  function textIn(pages, parts) { return [].concat.apply([], parts.map(function (p) { return inPart(pages, p).map(function (l) { return l.s; }); })).join('\n').replace(/[._\u2026]{4,}/g, ' ').replace(/[ \t]+/g, ' ').trim(); }
  function width(c) { return c.l.it[0].w; }
  function marksOf(t, answers) {
    if (answers) return 0; var m = t.match(/total(?: for question \d+)?(?: is)?[\s:]*\[?\(?(\d{1,3})\s*(?:marks?)?/i); if (m && +m[1] < 100) return +m[1];
    var sum = 0; (t.match(/\[\s*\d{1,2}\s*(?:marks?)?\s*\]|\(\s*\d{1,2}\s*marks?\s*\)/gi) || []).forEach(function (k) { sum += Number(k.match(/\d+/)[0]); });
    if (!sum) (t.match(/\((\d{1,2})\)(?=\s*(\n|$))/g) || []).forEach(function (k) { sum += Number(k.match(/\d+/)[0]); }); return sum > 100 ? 0 : sum;
  }
  var MARK = /\[\s*\d{1,2}\s*(?:marks?)?\s*\]|\(\s*\d{1,2}\s*marks?\s*\)|\(\d{1,2}\)\s*$/i;
  var COVER = [/^instructions\b/im, /^information\b/im, /answer all (the )?questions/i, /candidate (name|number)|cent(re|er) number|write your name/i, /total marks? for this paper|marks for each question/i, /bar ?codes?/i, /this document (has|consists)|blank pages are/i, /(black|blue)[^\n]{0,20}\bpen\b/i, /you (must|will) (answer|need)|additional materials|time allowed/i, /\b\d+ (hours?|minutes)\b/i, /calculator/i];
  var ANSWERS = /^(?:\W*)(?:mark(?:ing|s)?\s*schemes?|answers?|answer key|model answers|solutions|worked solutions|suggested answers)\b/i;

  function find(pages, answers) {
    var all = [].concat.apply([], pages.map(lines)); furniture(all, pages);
    /* A cover or instructions page: its numbered rules are not questions. Real question pages print marks such as [2]. */
    if (!answers && pages.length > 1) pages.forEach(function (p, i) { var here = all.filter(function (l) { return l.page === i; }), t = here.map(function (l) { return l.s; }).join('\n'); if (COVER.filter(function (r) { return r.test(t); }).length >= 3 && !here.some(function (l) { return MARK.test(l.s); })) here.forEach(function (l) { l.off = true; }); });
    /* The copyright notes close a paper. Nothing after them is a question. */
    var close = -1; all.forEach(function (l, i) { if (close < 0 && /^permission to reproduce|to avoid the issue of disclosure|^(copyright )?acknowledge?ments?:?$/i.test(l.s) && l.page >= (pages.length - 1) * 0.5) close = i; }); if (close >= 0) all.slice(close).forEach(function (l) { l.off = true; });
    var L = all.filter(function (l) { return !l.off; }), turn = null;
    /* a marking scheme further on in the same file: a heading, and then the count starts again */
    if (!answers) L.some(function (l, i) { if (!i || l.s.length > 70 || !ANSWERS.test(l.s)) return false; var after = chain(L.slice(i + 1), pages, true), before = chain(L.slice(0, i), pages, false); if (after.length < 1 || before.length < 1 || after[0].n > before[0].n + 1) return false; turn = { page: l.page, y: l.y }; L = L.slice(0, i); return true; });
    var K = chain(L, pages, answers), marked = !answers && K.length && L.filter(function (l) { return MARK.test(l.s); }).length >= 0.6 * K.length;
    pages.forEach(function (p, i) { p.skip = all.filter(function (l) { return l.page === i && l.off; }).map(function (l) { return { page: i, x: l.x - 2, y: l.y - 2, w: Math.max.apply(null, l.it.map(function (k) { return k.x + k.w; })) - l.x + 4, h: l.h + 4 }; }); });
    var first = K.length ? L.indexOf(K[0].l) : 0, body = L.slice(first), right = Math.max.apply(null, [0].concat(body.map(function (l) { var k = l.it[l.it.length - 1]; return k.x + k.w; }))), leftmost = K.length ? Math.min.apply(null, K.map(function (c) { return c.l.x; })) : 0;
    var qs = K.map(function (c, k) {
      var next = K[k + 1], from = L.indexOf(c.l), to = next ? L.indexOf(next.l) : L.length, mine = L.slice(from, to), parts = [], last = next ? next.l.page : turn ? turn.page : pages.length - 1;
      for (var p = c.l.page; p <= last; p++) {
        /* a page that starts with the next question gives nothing to this one */
        var here = all.filter(function (l) { return l.page === p; }), top = here.filter(function (l) { return l.off && l.end < 0.2 * pages[p].h; }).reduce(function (a, l) { return Math.max(a, l.end + 3); }, 0), foot = here.filter(function (l) { return l.off && l.y > 0.8 * pages[p].h; }).reduce(function (a, l) { return Math.min(a, l.y - 3); }, pages[p].h);
        var y0 = p === c.l.page ? Math.max(0, c.l.y - 5) : top, y1 = next && p === next.l.page ? next.l.y - 5 : turn && !next && p === turn.page ? turn.y - 5 : foot; if (y1 - y0 < 8) continue;
        if (p > c.l.page && !mine.some(function (l) { return l.page === p; }) && (!next || here.some(function (l) { return /^blank page$/i.test(l.s); }))) continue;
        if (p > c.l.page && next && p === next.l.page && !mine.some(function (l) { return l.page === p; }) && next.l.y < 0.22 * pages[p].h) continue; parts.push({ page: p, y0: y0, y1: y1 });
      }
      /* The last question ends at its last marks and the answer line under them, not at the notes on the last page. */
      if (marked && !next) { var z = -1; mine.forEach(function (l, i) { if (MARK.test(l.s)) z = i; }); while (z >= 0 && mine[z + 1] && (/^[\s._\u2026]+$/.test(mine[z + 1].s) || /^[A-E]\b[\s.)]/.test(mine[z + 1].s))) z++; if (z >= 0) { var stop = mine[z]; mine = mine.slice(0, z + 1); parts = parts.filter(function (p) { return p.page <= stop.page; }); if (parts.length && parts[parts.length - 1].page === stop.page) parts[parts.length - 1].y1 = Math.min(parts[parts.length - 1].y1, stop.end + 5); } }
      var text = mine.map(function (l, i) { return i ? l.s : l.s.slice(c.len).trim(); }).filter(Boolean).join('\n'), hide = [];
      hidden(c.l, c.len, hide); if (answers) mine.slice(1).forEach(function (l) { var st = starter(l, true); if (st && st.n === c.n && Math.abs(l.x - c.l.x) < 14) hidden(l, st.len, hide); });
      parts.forEach(function (p) { hide = hide.concat(pages[p.page].skip.filter(function (k) { return k.y + k.h > p.y0 && k.y < p.y1; })); });
      return { n: c.n, box: { x0: Math.max(0, leftmost - 4), x1: right + 8 }, marks: marksOf(text, answers), text: text.replace(/[._\u2026]{4,}/g, ' ').replace(/[ \t]+/g, ' ').trim(), parts: parts, hide: hide };
    });
    return { qs: qs, turn: turn };
  }

  /* ---------- what a question is about ---------- */
  var TOPICS = {
    biology: { 'Cells': 'cell membrane nucleus cytoplasm mitochondria chloroplast ribosome vacuole organelle microscope magnification', 'Movement into and out of cells': 'diffusion osmosis active transport water potential concentration gradient plasmolysed turgid', 'Enzymes': 'enzyme substrate active site amylase protease lipase denature optimum', 'Plant nutrition': 'photosynthesis chlorophyll stomata palisade mesophyll guard leaf glucose starch', 'Human nutrition and digestion': 'digestion digestive stomach intestine villi pancreas liver bile teeth diet vitamin oesophagus saliva', 'Transport in plants': 'xylem phloem transpiration potometer translocation root hair', 'Circulation and blood': 'heart blood artery arteries vein capillary ventricle atrium valve plasma platelets haemoglobin coronary circulatory pulse', 'Breathing and respiration': 'lungs lung alveoli trachea bronchi diaphragm ribs breathing respiration aerobic anaerobic lactic ventilation', 'Excretion': 'kidney urine urea ureter bladder nephron glomerulus excretion dialysis', 'Coordination and response': 'neurone nerve reflex synapse brain spinal eye retina iris hormone adrenaline insulin auxin tropism receptor', 'Homeostasis': 'homeostasis sweat vasodilation vasoconstriction glucagon temperature skin', 'Reproduction': 'reproduction pollen ovule ovary uterus sperm fertilisation placenta menstrual testosterone oestrogen embryo flower pollination', 'Inheritance': 'gene allele dominant recessive genotype phenotype heterozygous homozygous chromosome mitosis meiosis dna punnett', 'Evolution and variation': 'variation mutation natural selection evolution adaptation species', 'Disease and immunity': 'pathogen antibody vaccine immunity bacteria virus infection lymphocyte phagocyte antibiotic', 'Ecology': 'ecosystem food chain web producer consumer decomposer habitat population biomass trophic nitrogen carbon deforestation pollution', 'Skeleton and muscles': 'skeleton bone muscle joint tendon ligament biceps triceps cartilage', 'Classification': 'classification kingdom vertebrate arthropod dichotomous binomial mammal fungi' },
    chemistry: { 'States of matter': 'solid liquid gas melting boiling evaporation condensation sublimation particles kinetic', 'Atomic structure': 'proton neutron electron isotope nucleon shell atomic electronic', 'Bonding': 'ionic covalent metallic bond lattice giant molecule dot-and-cross graphite diamond', 'Moles and equations': 'mole moles relative formula mass empirical balanced concentration yield stoichiometry', 'Electrolysis': 'electrolysis electrode anode cathode electrolyte electroplating', 'Energy changes': 'exothermic endothermic enthalpy activation bond energy', 'Rates of reaction': 'rate catalyst collision surface area reaction faster', 'Reversible reactions': 'equilibrium reversible haber contact process', 'Acids, bases and salts': 'acid alkali base salt neutralisation ph indicator titration hydroxide', 'Periodic Table': 'periodic group period halogen alkali noble transition', 'Metals': 'metal reactivity extraction rust alloy blast furnace displacement aluminium iron zinc', 'Air and water': 'atmosphere pollutant greenhouse nitrogen oxides chlorination', 'Organic chemistry': 'alkane alkene hydrocarbon polymer ethanol carboxylic ester cracking fractional petroleum homologous', 'Separation and analysis': 'chromatography filtration distillation crystallisation flame test precipitate cation anion' },
    physics: { 'Motion': 'speed velocity acceleration distance time graph', 'Forces': 'force weight friction resultant newton moment pivot spring extension', 'Momentum': 'momentum impulse collision', 'Energy and power': 'energy work power efficiency kinetic potential joules renewable', 'Pressure and density': 'pressure density pascal depth volume mass', 'Thermal physics': 'heat temperature conduction convection radiation thermal evaporation specific capacity latent', 'Waves': 'wave wavelength frequency amplitude reflection refraction diffraction', 'Light': 'light lens mirror ray critical angle spectrum prism optical', 'Sound': 'sound echo ultrasound loudness pitch', 'Electricity': 'current voltage resistance circuit ammeter voltmeter ohm charge fuse diode potential', 'Magnetism': 'magnet magnetic electromagnet motor generator transformer coil induced', 'Nuclear physics': 'radioactive alpha beta gamma half-life nucleus decay isotope fission fusion', 'Space physics': 'orbit planet star galaxy solar moon universe redshift' },
    mathematics: { 'Number': 'prime factor multiple hcf lcm fraction reciprocal rounding symbols calculator power root surd decimal integer', 'Percentages and money': 'percentage percent profit loss interest invests savings account discount price sells buys cost exchange', 'Ratio and proportion': 'ratio proportion proportional share scale map', 'Time and units': 'time hours minutes months years older younger kilometres metres litres grams convert change', 'Accuracy and standard form': 'nearest bounds bound correct significant estimate standard form', 'Sets': 'venn set union intersection universal subset', 'Algebra': 'solve factorise expand simplify equation equations inequality formula subject quadratic simultaneous function', 'Sequences': 'sequence term nth rule', 'Coordinate geometry': 'gradient midpoint coordinates y-intercept line graph perpendicular', 'Geometry': 'angle angles polygon tangent similar congruent symmetry quadrilateral triangle interior exterior parallel bearing', 'Mensuration': 'area perimeter volume cylinder cone sphere surface prism sector arc circumference diameter radius trapezium cuboid', 'Trigonometry': 'sin cos tan trigonometry sine cosine pythagoras elevation', 'Transformations and vectors': 'vector translation rotation reflection enlargement enlarged transformation centre', 'Probability': 'probability random tree bag dice spinner outcome', 'Statistics': 'mean median mode range histogram frequency scatter cumulative quartile stem-and-leaf pie chart', 'Calculus': 'differentiate integrate derivative dy/dx integral stationary' },
    geography: { 'Rivers': 'river waterfall meander delta floodplain discharge erosion', 'Coasts': 'coast longshore spit beach cliff wave-cut coral', 'Earthquakes and volcanoes': 'earthquake volcano plate tectonic magma epicentre', 'Weather and climate': 'climate weather rainfall temperature tropical rainforest desert', 'Population': 'population birth death migration density pyramid', 'Settlement': 'settlement urban city rural slum megacity', 'Industry and energy': 'industry factory energy renewable tourism', 'Farming and food': 'farming agriculture crop irrigation food' },
    'computer-science': { 'Data representation': 'binary hexadecimal denary ascii bit byte compression pixel', 'Hardware': 'cpu ram rom register processor storage sensor embedded', 'Networks': 'network router ip mac packet internet protocol', 'Security': 'malware phishing encryption firewall password', 'Algorithms': 'algorithm flowchart pseudocode trace sort search loop', 'Programming': 'variable array procedure function iteration selection string', 'Databases': 'database sql record field primary', 'Logic': 'logic gate truth nand nor xor' },
    economics: { 'Demand and supply': 'demand supply price equilibrium elasticity market', 'Money and banking': 'money bank interest central', 'Government policy': 'tax fiscal monetary budget government subsidy', 'Trade': 'trade export import tariff exchange', 'Growth and employment': 'gdp inflation unemployment growth' },
    'business-studies': { 'Business activity': 'stakeholder entrepreneur objective partnership sole trader limited', 'People': 'motivation recruitment training leadership wage', 'Marketing': 'marketing price promotion segment brand', 'Operations': 'production quality lean break-even stock', 'Finance': 'cash flow profit loan balance ratio' }
  };
  TOPICS['cbc-biology'] = TOPICS.biology; TOPICS['cbc-chemistry'] = TOPICS.chemistry; TOPICS['cbc-physics'] = TOPICS.physics; TOPICS['cbc-mathematics'] = TOPICS.mathematics; TOPICS['cbc-geography'] = TOPICS.geography; TOPICS['cbc-computer-science'] = TOPICS['computer-science']; TOPICS['further-mathematics'] = TOPICS.mathematics;
  TOPICS.science = TOPICS['cbc-integrated-science'] = Object.assign({}, TOPICS.biology, TOPICS.chemistry, TOPICS.physics);
  /* Wide ideas that a question may never name */
  var IDEAS = { 'human body': 'heart blood lung kidney liver stomach intestine brain bone muscle skin digest breath nerve hormone skeleton artery alveoli organ', 'body systems': 'heart blood lung kidney digest breath nerve hormone skeleton', 'plants': 'leaf root stem xylem phloem photosynthesis flower pollen stomata chlorophyll', 'electricity': 'current voltage resistance circuit ammeter voltmeter ohm potential difference charge', 'forces': 'force newton weight friction moment spring acceleration', 'shapes': 'triangle circle rectangle polygon quadrilateral cylinder cone sphere', 'space': 'orbit planet star galaxy moon solar', 'environment': 'pollution ecosystem deforestation habitat greenhouse climate', 'genetics': 'gene allele chromosome genotype phenotype dna inherit', 'breathing': 'lung alveoli trachea diaphragm bronch', 'digestion': 'digest stomach intestine enzyme villi bile', 'chemical bonding': 'ionic covalent metallic bond lattice', 'triangles': 'triangle pythagoras sine cosine hypotenuse' };

  function norm(t) { return ' ' + String(t || '').toLowerCase().replace(/[^a-z0-9\-\/]+/g, ' ').trim() + ' '; }
  /* A word also stands for its plain endings: lung and lungs, digest and digestion. */
  function count(text, word) { var i = -1, n = 0; while ((i = text.indexOf(' ' + word, i + 1)) >= 0) n++; return n; }
  function stem(w) { return w.length > 4 ? w.replace(/(?:ies)$/, 'y').replace(/([^s])s$/, '$1') : w; }
  function topic(subjectId, text) {
    var T = TOPICS[subjectId], t = norm(text), best = ''; if (!T) return ''; var top = 0;
    Object.keys(T).forEach(function (k) { var s = T[k].split(' ').reduce(function (a, w) { var c = count(t, stem(w)); return a + (c ? 1 + Math.min(2, c - 1) * 0.3 : 0); }, 0); if (s > top) { top = s; best = k; } }); return best;
  }
  function terms(q) {
    q = norm(q).trim(); if (!q) return []; var out = [q].concat(q.split(' ').length > 1 ? q.split(' ').filter(function (w) { return w.length > 2 && !/^(the|and|for|with|from|about)$/.test(w); }).map(stem) : [stem(q)]);
    Object.keys(IDEAS).forEach(function (k) { if (q === k || stem(q) === stem(k)) out = out.concat(IDEAS[k].split(' ').map(function (w) { return '~' + w; })); }); return out.filter(function (w, i) { return out.indexOf(w) === i; });
  }
  /* The whole phrase counts most, then every word of it, then the ideas it stands for. */
  function match(text, q) {
    var t = norm(text), W = terms(q); if (!W.length) return 1; var phrase = W[0], words = W.slice(1).filter(function (w) { return w[0] !== '~'; }), near = W.filter(function (w) { return w[0] === '~'; });
    if (count(t, phrase)) return 100 + count(t, phrase); if (words.length && words.every(function (w) { return count(t, w); })) return 50; var n = near.filter(function (w) { return count(t, w.slice(1)); }).length; return n ? 10 + n : 0;
  }
  return { find: find, split: split, header: header, table: table, label: label, agree: agree, lines: lines, textIn: textIn, marksOf: marksOf, topic: topic, topicsOf: function (id) { return Object.keys(TOPICS[id] || {}); }, terms: terms, match: match };
})();
if (typeof module !== 'undefined') module.exports = BankRead;
