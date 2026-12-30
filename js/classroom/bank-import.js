/* =========================================================
   LEARNING RESOURCES BANK: uploading PDFs of questions
   ---------------------------------------------------------
     BankImport.open({ subjectId, subjectName, uid, year, years, board, boards, had, done })
   Each question is found by bank-read.js, cut out of the page as a picture (so its diagrams, tables and
   sums stay exactly as they were) and saved with its words, which is what search looks through. The
   Studio Desk checks every cut before anything is saved. A page that is only a picture is read with OCR.

   Firestore  resourceBank/{importId}   { kind: 'import', title, source, own, count, marks, topics, tutors, files }
              bankQuestions/{id}        { importId, subjectId, board, year, topic, text, marks, pics, apics, atext, source, own, tutors }
   Storage    resource-files/{subjectId}/rb_{importId}/...
========================================================= */
(function (global) {
  'use strict';
  var R = global.BankRead, PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/', OCR = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js', Z = 2.4, MAX = 60 * 1024 * 1024;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function ic(n) { return '<i class="fas ' + n + '" aria-hidden="true"></i>'; }
  function script(src, what) { return new Promise(function (ok, no) { var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = function () { no(new Error(what + ' did not load. Check your connection and try again.')); }; document.head.appendChild(s); }); }
  function plural(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }
  /* The same question uploaded twice gives the same mark. */
  function mark(t) { var h = 5381, s = String(t).toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 600); for (var i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return s.length < 20 ? '' : s.length + '_' + h.toString(36); }

  /* Nothing in the outer margins belongs to a question: that is where 'do not write here' stands. */
  function inside(items, w) { return items.filter(function (i) { var m = i.x + i.w / 2; return m > 0.05 * w && m < 0.95 * w; }); }
  /* A copy without its ruled lines, which hide the words of a table from the text reader. */
  function bare(c) {
    var W = c.width, N = c.height, o = document.createElement('canvas'); o.width = W; o.height = N; var x = o.getContext('2d', { willReadFrequently: true }); x.drawImage(c, 0, 0); var I = x.getImageData(0, 0, W, N), d = I.data, dark = new Uint8Array(W * N), i, a, b, r, min = 40 * Z;
    for (i = 0; i < dark.length; i++) dark[i] = d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2] < 560 ? 1 : 0; function white(k) { if (k >= 0 && k < dark.length) d[k * 4] = d[k * 4 + 1] = d[k * 4 + 2] = 255; }
    for (b = 0; b < N; b++) for (a = 0, r = 0; a <= W; a++) { if (a < W && dark[b * W + a]) r++; else { if (r > min) for (i = a - r; i < a; i++) { white(b * W + i); white((b - 1) * W + i); white((b + 1) * W + i); } r = 0; } }
    for (a = 0; a < W; a++) for (b = 0, r = 0; b <= N; b++) { if (b < N && dark[b * W + a]) r++; else { if (r > min) for (i = b - r; i < b; i++) { white(i * W + a); if (a) white(i * W + a - 1); if (a < W - 1) white(i * W + a + 1); } r = 0; } }
    x.putImageData(I, 0, 0); return o;
  }

  /* Several at a time, in order of the list. */
  async function many(L, n, fn) { var at = 0; await Promise.all(Array.from({ length: Math.min(n, L.length) }, async function () { while (at < L.length) { var i = at++; await fn(L[i], i); } })); }

  /* ---------- the text readers for scans: a few side by side, kept until the window closes ---------- */
  var team = null, turn = Promise.resolve();
  function readers() {
    if (!team) { team = (async function () { if (!global.Tesseract) await script(OCR, 'The text reader for scans'); var n = Math.max(1, Math.min(4, Math.floor((navigator.hardwareConcurrency || 2) / 2))); return Promise.all(Array.from({ length: n }, function () { return Tesseract.createWorker('eng'); })); })(); team.catch(function () { team = null; }); }
    return team;
  }
  function dismiss() { if (!team) return; var t = team; team = null; t.then(function (W) { W.forEach(function (w) { w.terminate(); }); }).catch(function () {}); }
  /* mode: '3' for a page, '7' for one line. jobs: functions that take a reader. */
  function readAll(mode, jobs) {
    var p = turn.then(async function () { var W = await readers(), at = 0; await Promise.all(W.slice(0, jobs.length).map(async function (w) { if (w.mode !== mode) { await w.setParameters({ tessedit_pageseg_mode: mode }); w.mode = mode; } while (at < jobs.length) await jobs[at++](w); })); });
    turn = p.catch(function () {}); return p;
  }
  function library() { return global.pdfjsLib ? Promise.resolve() : (library.p = library.p || script(PDFJS + 'pdf.min.js', 'The PDF reader').then(function () { pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.js'; }, function (e) { library.p = null; throw e; })); }

  /* ---------- pages that lie on their side, stand on their head or lean ---------- */
  function spun(c, deg, lean) {
    var q = deg % 180 !== 0, o = document.createElement('canvas'); o.width = q ? c.height : c.width; o.height = q ? c.width : c.height; var x = o.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, o.width, o.height);
    x.translate(o.width / 2, o.height / 2); x.rotate((deg + (lean || 0)) * Math.PI / 180); x.drawImage(c, -c.width / 2, -c.height / 2); return o;
  }
  /* Lines of writing leave white gaps between them. The way the gaps run says whether a scan lies on its side, and how far it leans. */
  function lie(c) {
    var k = 900 / Math.max(c.width, c.height), W = Math.max(1, Math.round(c.width * k)), N = Math.max(1, Math.round(c.height * k)), o = document.createElement('canvas'); o.width = W; o.height = N; var x = o.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.fillStyle = '#fff'; x.fillRect(0, 0, W, N); x.drawImage(c, 0, 0, W, N);
    var d = x.getImageData(0, 0, W, N).data, X = [], Y = [], i, a, b; for (b = 0; b < N; b++) for (a = 0; a < W; a++) { i = (b * W + a) * 4; if (d[i] + d[i + 1] + d[i + 2] < 600) { X.push(a - W / 2); Y.push(b - N / 2); } }
    function gaps(U, V, deg) { var t = deg * Math.PI / 180, co = Math.cos(t), si = Math.sin(t), H = new Float64Array(1400), z = 0, j; for (j = 0; j < U.length; j++) H[Math.round(V[j] * co + U[j] * si) + 700]++; for (j = 1; j < 1400; j++) z += (H[j] - H[j - 1]) * (H[j] - H[j - 1]); return z; }
    function best(U, V) {
      var flat = gaps(U, V, 0), top = { deg: 0, z: flat }; function look(g) { var z = gaps(U, V, g); if (z > top.z) top = { deg: g, z: z }; }
      for (var g = -7; g <= 7; g += 0.5) look(g); for (var m = top.deg, f = -4; f <= 4; f++) look(m + f / 10); return top.z > flat * 1.12 ? top : { deg: 0, z: top.z };
    }
    if (X.length < 60) return { side: false, lean: 0 }; var up = best(X, Y), on = best(Y.map(function (v) { return -v; }), X), side = on.z > up.z * 1.15; return { side: side, lean: side ? on.deg : up.deg };
  }
  /* How much of what was read is real words: writing that is upside down comes out as rubbish. */
  function sense(L) { var good = 0, all = 0; L.forEach(function (k) { var t = k.text.trim(); if (!t) return; all++; if (k.confidence > 65 && /^[("']?[A-Za-z]{3,}[).,;:?!"']*$/.test(t)) good += Math.min(8, t.length); }); return { good: good, sure: good >= 24 && good > all * 1.3 }; }
  var WORDS = /\b(the|and|of|is|in|to|answer|question|marks?|total|les?|des?|la|et|na|ya|wa|kwa|ni)\b/i;

  /* ---------- one PDF ---------- */
  async function openPdf(file, say) {
    await library(); pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.js';
    var pdf; try { pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise; } catch (e) { throw new Error(/password/i.test(e.name + e.message) ? file.name + ' is locked with a password. Save a copy without one and try again.' : file.name + ' could not be opened. It may be damaged.'); }
    var pages = [], poor = [], cache = [], turned = [], leans = [], raw = [], got = 0;
    /* The words of a page once it is turned by that much */
    function lay(n) {
      var v = raw[n].page.getViewport({ scale: 1, rotation: (raw[n].page.rotate + turned[n]) % 360 }), items = raw[n].items.map(function (i) { var m = pdfjsLib.Util.transform(v.transform, i.transform), h = Math.hypot(m[2], m[3]) || i.height || 10; return { m: m, s: i.str, x: m[4], y: m[5] - h * 0.92, w: i.width, h: h * 1.2 }; });
      items = items.filter(function (i) { return i.m[0] > 0 && Math.abs(i.m[1]) < 0.3 * Math.hypot(i.m[0], i.m[1]) + 0.01; }); items.forEach(function (i) { delete i.m; }); pages[n] = { w: v.width, h: v.height, items: inside(items, v.width) };
    }
    say('Reading ' + file.name, 0); await Promise.all(Array.from({ length: pdf.numPages }, async function (z, n) {
      var page = await pdf.getPage(n + 1), v = page.getViewport({ scale: 1 }), t = await page.getTextContent(), way = [0, 0, 0, 0], met = {}; raw[n] = { page: page, items: t.items.filter(function (i) { return i.str && i.str.trim(); }) };
      /* which way most of the writing runs. Words that only repeat, such as 'do not write here' down the edge, count once */
      raw[n].items.forEach(function (i) { if (met[i.str]) return; met[i.str] = 1; var m = pdfjsLib.Util.transform(v.transform, i.transform); way[(Math.round(Math.atan2(m[1], m[0]) / (Math.PI / 2)) + 4) % 4] += i.str.trim().length; });
      var q = way.indexOf(Math.max.apply(null, way)); raw[n].way = (360 - q * 90) % 360; raw[n].plain = way[0]; raw[n].most = way[q]; say('Reading ' + file.name, ++got / pdf.numPages * 0.12);
    }));
    /* a page with very little on it follows the others */
    var votes = {}; raw.forEach(function (p) { votes[p.way] = (votes[p.way] || 0) + p.most; }); raw.forEach(function (p, n) { turned[n] = p.way && p.most < 120 && votes[p.way] < votes[0] ? 0 : p.way; lay(n); if (pages[n].items.map(function (i) { return i.s; }).join('').replace(/[^\x20-\x7e]/g, '').length < 25) poor.push(n); });
    /* hidden words that a scanner guessed from a page lying the wrong way are no words at all */
    var said = pages.map(function (p) { return p.items.map(function (i) { return i.s; }).join(' '); }).join(' '); if (said.length > 300 && !WORDS.test(said)) { poor = pages.map(function (p, n) { return n; }); }
    async function canvas(i) {
      var hit = cache.filter(function (c) { return c.i === i; })[0]; if (hit) return hit.c; return drawing = drawing.then(function () { return paintPage(i); }, function () { return paintPage(i); }); }
    var drawing = Promise.resolve();
    async function paintPage(i) {
      var hit = cache.filter(function (c) { return c.i === i; })[0]; if (hit) return hit.c; var pg = await pdf.getPage(i + 1), vp = pg.getViewport({ scale: Z, rotation: (pg.rotate + turned[i]) % 360 }), c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height); var x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); await pg.render({ canvasContext: x, viewport: vp }).promise; if (leans[i]) { var flat = spun(c, 0, leans[i]); c.width = 0; c = flat; }
      cache.push({ i: i, c: c }); if (cache.length > 6) { var old = cache.shift(); old.c.width = 0; } return c;
    }
    var doc = { file: file, pages: pages, canvas: canvas, read: 0, turned: turned, leans: leans,
      /* a scan turns out to lie another way: from here on the page is painted upright */
      upright: function (i, deg, lean) { if (!deg && !lean) return; turned[i] = (turned[i] + deg) % 360; leans[i] = lean || 0; cache = cache.filter(function (c) { if (c.i === i) c.c.width = 0; return c.i !== i; }); var v = raw[i].page.getViewport({ scale: 1, rotation: (raw[i].page.rotate + turned[i]) % 360 }); pages[i].w = v.width; pages[i].h = v.height; },
      close: function () { cache.forEach(function (c) { c.c.width = 0; }); cache = []; pdf.destroy(); } };
    if (poor.length) await ocr(doc, poor, say); return doc;
  }
  /* A scanned page: its words are read from the picture. */
  async function ocr(doc, list, say) {
    var full = []; for (var i of list) { var c = await doc.canvas(i), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, ink = 0; for (var k = 0; k < d.length; k += 160) if (d[k] < 160) ink++; if (ink > d.length / 160 * 0.002) full.push(i); } if (!full.length) return;
    say('This is a scan. Reading its words', 0.12); readers(); doc.scan = {}; var done = 0, shots = [], usual = { false: 0, true: 90 };
    for (var n of full) { var c0 = await doc.canvas(n), l = lie(c0), even = l.lean ? spun(c0, 0, l.lean) : c0; shots.push({ n: n, c: bare(even), lie: l }); if (even !== c0) even.width = 0; }
    async function hear(w, z, deg) { var c = deg ? spun(z.c, deg) : z.c, r = (await w.recognize(c)).data.words || []; if (c !== z.c) c.width = 0; return { g: sense(r), words: r, deg: deg }; }
    await readAll('3', shots.map(function (z) { return async function (w) {
      /* first the way the lines run, as the pages before it lay; the other ways only when that makes no sense */
      var first = usual[z.lie.side]; for (var way of [first, (first + 180) % 360, (first + 90) % 360, (first + 270) % 360]) { var h = await hear(w, z, way); if (!z.win || h.g.good > z.win.g.good * 1.2) z.win = h; if (h.g.sure) break; }
      if (z.win.g.sure) usual[z.win.deg % 180 !== 0] = z.win.deg; done++; say('Reading scanned pages, ' + done + ' of ' + full.length + ' done', 0.12 + 0.68 * done / full.length);
    }; }));
    /* a page of drawings with few words lies as the others do */
    var ways = {}, most = null; shots.forEach(function (z) { if (z.win.g.sure) ways[z.win.deg] = (ways[z.win.deg] || 0) + 1; }); Object.keys(ways).forEach(function (d) { if (most === null || ways[d] > ways[most]) most = d; });
    if (most !== null) await readAll('3', shots.filter(function (z) { return !z.win.g.sure && z.win.deg !== +most; }).map(function (z) { return async function (w) { z.win = await hear(w, z, +most); }; }));
    shots.forEach(function (z) {
      z.c.width = 0; doc.upright(z.n, z.win.deg, z.lie.lean); doc.scan[z.n] = 1; doc.read++;
      doc.pages[z.n].items = inside(z.win.words.filter(function (k) { return k.confidence > 35 && k.text.trim(); }).map(function (k) { return { s: k.text, x: k.bbox.x0 / Z, y: k.bbox.y0 / Z, w: (k.bbox.x1 - k.bbox.x0) / Z, h: (k.bbox.y1 - k.bbox.y0) / Z }; }), doc.pages[z.n].w);
    });
  }
  /* The ruled lines of a marking scheme table, read from the page itself: where its rows and columns really are. */
  async function rules(doc, say) {
    var before = null;
    for (var i = 0; i < doc.pages.length; i++) {
      var P = doc.pages[i], H = R.header(P); if (!H && !before) continue; var c = await doc.canvas(i), W = c.width, N = c.height, d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, N).data, h = [], v = [], x, y; function dark(X, Y) { var o = (Y * W + X) * 4; return d[o] + d[o + 1] + d[o + 2] < 510; }
      function near(L, k) { if (L.length && k - L[L.length - 1][1] <= 4) L[L.length - 1][1] = k; else L.push([k, k]); } function mid(k) { return (k[0] + k[1]) / 2 / Z; }
      /* a line may lean by a dot or two on a scan */
      for (y = 1; y < N - 1; y++) { var run = 0, best = 0; for (x = 0; x < W; x++) { if (dark(x, y) || dark(x, y - 1) || dark(x, y + 1)) { run++; if (run > best) best = run; } else run = 0; } if (best > W * 0.4) near(h, y); }
      h = h.map(mid); var up = H ? h.filter(function (k) { return k < H.mid; }).pop() : h[0], down = H ? h.filter(function (k) { return k > H.mid; })[0] : h[1]; if (up === undefined || down === undefined || H && down - up > 90) continue;
      var a = Math.ceil(up * Z) + 4, b = Math.floor(down * Z) - 4; if (b - a < 12) continue; for (x = 1; x < W - 1; x++) { var n = 0; for (y = a; y <= b; y++) if (dark(x, y) || dark(x - 1, y) || dark(x + 1, y)) n++; if (n > (b - a) * 0.92) near(v, x); } v = v.map(mid);
      /* a table that runs on without its heading has the same columns */
      if (!H && (v.length !== before.length || v.some(function (k, z) { return Math.abs(k - before[z]) > 5; }))) continue; P.rules = { h: h, v: v, same: !H }; before = v;
      if (doc.scan && doc.scan[i] && v.length >= 4) await cells(doc, i, H, say);
    }
  }
  /* On a scan the numbers of the Question and Marks columns stand alone and are easily missed, so each cell is read by itself. */
  async function cells(doc, i, H, say) {
    var P = doc.pages[i], h = P.rules.h.filter(function (y) { return !H || y > H.mid; }), v = P.rules.v, b = bare(await doc.canvas(i)); function col(x) { for (var k = 0; k + 1 < v.length; k++) if (x > v[k] && x < v[k + 1]) return [v[k], v[k + 1]]; return null; }
    H = H || doc.head; doc.head = H; var C = [col(H.q), col(H.m)], jobs = [], put = []; if (!C[0] || !C[1]) return; say('Reading the numbers in the marking scheme'); var did = 0, start = 0.82 + 0.16 * i / doc.pages.length;
    for (var r = 0; r + 1 < h.length; r++) { if (h[r + 1] - h[r] < 9) continue; [0, 1].forEach(function (k) { var top = h[r], low = h[r + 1]; jobs.push(async function (w) {
      var y0 = top + 2, y1 = Math.min(low - 2, top + 30), box = C[k], t = (await w.recognize(b, { rectangle: { left: Math.round((box[0] + 2) * Z), top: Math.round(y0 * Z), width: Math.round((box[1] - box[0] - 4) * Z), height: Math.round((y1 - y0) * Z) } })).data.text.replace(/\s+/g, '');
      t = k ? (t.replace(/^([MAB])[Il|\]]$/, '$11').replace(/^[Il|\]]$/, '1').match(/^[MAB]?\d{1,2}/) || [''])[0] : t.replace(/^[Il|\]\[]/, '1').replace(/^S/, '5').replace(/^B/, '8').replace(/[{\[]/g, '(').replace(/[}\]]/g, ')').replace(/\((?:1|l|I|j)\)/g, '(i)').replace(/\((?:11|il|ll|i1|1i|li|ii|if|it)\)/g, '(ii)').replace(/\((?:111|iil|ili|iii|lii|ill)\)/g, '(iii)');
      put.push({ box: box, a: top, b: low, t: t }); say('', start + 0.16 / doc.pages.length * ++did / jobs.length);
    }); }); }
    await readAll('7', jobs); b.width = 0;
    put.forEach(function (p) { P.items = P.items.filter(function (z) { var mx = z.x + z.w / 2, my = z.y + z.h / 2; return !(mx > p.box[0] && mx < p.box[1] && my > p.a && my < p.b); }); if (p.t) P.items.push({ s: p.t, x: p.box[0] + 6, y: p.a + 6, w: Math.min(p.box[1] - p.box[0] - 12, p.t.length * 6), h: 11 }); });
  }
  /* The part of the page a question stands on, with the old number painted over and the empty edges cut off. */
  async function cut(doc, q) {
    var out = [];
    for (var pi = 0; pi < q.parts.length; pi++) {
      var p = q.parts[pi], src = await doc.canvas(p.page), y0 = Math.max(0, Math.floor(p.y0 * Z)), h = Math.min(src.height, Math.ceil(p.y1 * Z)) - y0; if (h < 8) continue;
      var c = document.createElement('canvas'); c.width = src.width; c.height = h; var x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(src, 0, y0, src.width, h, 0, 0, src.width, h); x.fillStyle = '#fff';
      (q.hide || []).forEach(function (k) { if (k.page === p.page) x.fillRect(k.x * Z, k.y * Z - y0, k.w * Z, k.h * Z); });
      /* only the column the questions stand in: never the margins */
      var bx = p.x0 !== undefined ? [p.x0 + 1.6, p.x1 - 1.6] : q.box ? [q.box.x0, q.box.x1] : null; if (bx) { x.fillRect(0, 0, bx[0] * Z, h); x.fillRect(bx[1] * Z, 0, c.width, h); } if (p.x0 !== undefined) { x.fillRect(0, 0, c.width, 1.6 * Z); x.fillRect(0, h - 1.6 * Z, c.width, 1.6 * Z); }
      /* the foot of a bar code above the first question of a page: many thin strokes that touch the top edge */
      if (p.x0 === undefined && p.y0 < 0.14 * doc.pages[p.page].h) { var lim = Math.min(h, Math.round(12 * Z)), t = x.getImageData(0, 0, c.width, lim).data, strokes = function (r) { var n = 0, was = false; for (var k = 0; k < c.width; k++) { var on = t[(r * c.width + k) * 4] < 150; if (on && !was) n++; was = on; } return n; }; if (Math.max(strokes(0), strokes(1)) > 25) { var z = 0; while (z < lim && strokes(z) > 12) z++; x.fillRect(0, 0, c.width, z + 2); } }
      var d = x.getImageData(0, 0, c.width, h).data, a = [c.width, h, -1, -1]; for (var yy = 0; yy < h; yy++) for (var xx = 0; xx < c.width; xx++) { var o = (yy * c.width + xx) * 4; if (d[o] < 225 || d[o + 1] < 225 || d[o + 2] < 225) { if (xx < a[0]) a[0] = xx; if (xx > a[2]) a[2] = xx; if (yy < a[1]) a[1] = yy; if (yy > a[3]) a[3] = yy; } }
      if (a[2] < 0 || a[3] - a[1] < (p.x0 !== undefined ? 2 : 6)) continue; out.push({ c: c, c0: h, a: a, part: pi, top: y0 });
    }
    var left = Math.min.apply(null, out.map(function (o) { return o.a[0]; })), right = Math.max.apply(null, out.map(function (o) { return o.a[2]; }));
    return Promise.all(out.map(async function (o) {
      var X = Math.max(0, left - 6), Y = Math.max(0, o.a[1] - 6), w = Math.min(o.c.width, right + 8) - X, h = Math.min(o.c.height, o.a[3] + 8) - Y, c = document.createElement('canvas'); c.width = w; c.height = h; var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(o.c, X, Y, w, h, 0, 0, w, h);
      function blob(t, k) { return new Promise(function (ok) { c.toBlob(ok, t, k); }); } var png = await blob('image/png'), jpg = png.size > 90000 ? await blob('image/jpeg', 0.9) : null, b = jpg && jpg.size < png.size * 0.8 ? jpg : png; c.width = 0; o.c.width = 0;
      return { l: q.parts[o.part].l || '', m: q.parts[o.part].m || 0, page: q.parts[o.part].page, blob: b, url: URL.createObjectURL(b), w: Math.round(w / Z * 10) / 10, h: Math.round(h / Z * 10) / 10, part: o.part, y0: (o.top + Y) / Z, rest: Math.round((o.c0 - o.a[3]) / Z) };
    }));
  }

  var CSS = '.bi-drop{display:block;border:2px dashed var(--brand,#55BFB3);border-radius:10px;background:var(--paper,#F1F9F7);padding:1.6rem 1rem;text-align:center;cursor:pointer;font-weight:700;margin-bottom:1rem}.bi-drop.over,.bi-drop:hover{background:var(--sage,#E5F2EF)}.bi-drop:focus-within{outline:2px solid var(--brand,#55BFB3);outline-offset:2px}.bi-drop i{font-size:1.5rem;color:var(--brand-deep,#245F5A);display:block;margin-bottom:.4rem}.bi-drop small{display:block;margin-top:.25rem;font-weight:600;color:var(--muted,#5A6E6A)}.bi-drop input{position:absolute;opacity:0;pointer-events:none}.bi-job{display:grid;grid-template-columns:1fr 1fr auto;gap:.6rem;align-items:center;border:1px solid var(--line,#D5E4E0);border-radius:8px;padding:.6rem .7rem;margin-bottom:.5rem;font-size:.86rem}.bi-job b{overflow-wrap:anywhere}.bi-job select{width:100%}' +
    '.bi-q{border:1px solid var(--line,#D5E4E0);border-radius:10px;margin-bottom:.8rem;background:var(--surface,#fff)}.bi-q.out{opacity:.5}.bi-q>header{display:flex;flex-wrap:wrap;gap:.5rem;align-items:center;padding:.6rem .8rem;border-bottom:1px solid var(--line,#D5E4E0)}.bi-q>header b{width:28px;height:28px;display:grid;place-items:center;border-radius:6px;background:var(--brand-deep,#245F5A);color:#fff;font-size:.82rem}.bi-q>header label{display:inline-flex;align-items:center;gap:.35rem;font-size:.8rem;font-weight:700}.bi-q>header input[type=number]{width:62px}.bi-q>header .sp{flex:1}.bi-two{display:grid;grid-template-columns:1fr 1fr}.bi-two>div{padding:.8rem;min-width:0}.bi-two>div+div{border-left:1px solid var(--line,#D5E4E0);background:var(--paper,#F1F9F7)}.bi-two h4{margin:0 0 .5rem;font-size:.8rem;font-weight:700;color:var(--muted,#5A6E6A);display:flex;align-items:center;gap:.5rem;flex-wrap:wrap}.bi-two img{display:block;max-width:100%;height:auto;background:#fff}.bi-wait{height:90px;border-radius:8px;background:var(--sage,#E5F2EF)}.bi-cut img{cursor:crosshair;outline:2px solid var(--brand,#55BFB3)}.bi-pic{position:relative}.bi-l{font-size:.76rem;font-weight:700;color:var(--brand-deep,#245F5A);margin:.7rem 0 .2rem}.bi-l:first-child{margin-top:0}.bi-line{position:absolute;left:0;right:0;border-top:2px dashed #b8362a;pointer-events:none}@media(max-width:760px){.bi-two{grid-template-columns:1fr}.bi-two>div+div{border-left:0;border-top:1px solid var(--line,#D5E4E0)}.bi-job{grid-template-columns:1fr}}';
  function style() { if (document.getElementById('bi-css')) return; var s = document.createElement('style'); s.id = 'bi-css'; s.textContent = CSS; document.head.appendChild(s); }

  function open(o) {
    style(); var w = global.ResourceBank.window('Upload questions from PDF', true), files = [], jobs = [], opened = new Map(), set = { year: String(o.year || ''), board: o.board || o.boards[0][0], topic: '', own: '1', source: '', ok: false }, dead = false, docs = [], saved = 0, prog = new Map(), now0 = [], wheel = null, run = 0;
    library().catch(function () {}); w.onclose = function () { dead = true; tidy(); opened.forEach(function (p) { p.then(function (d) { d.close(); }).catch(function () {}); }); opened.clear(); dismiss(); if (saved) o.done(saved); };
    /* A file is read as soon as it is added, so its questions are there by the time they are asked for. */
    function ready(f) { if (!opened.has(f)) { var p = openPdf(f, sayOf(f)); opened.set(f, p); p.then(function () { sayOf(f)('', 0.82); }, function () { opened.delete(f); prog.delete(f); }); } return opened.get(f); }
    function ahead(i) { var j = jobs[i]; if (j) { ready(j.q); if (j.a) ready(j.a).then(ruled).catch(function () {}); } }
    function ruled(d) { return d.ruled = d.ruled || rules(d, sayOf(d.file)).then(function () { sayOf(d.file)('', 1); }); }
    function letGo(j) { [j.q, j.a].forEach(function (f) { if (f && opened.has(f) && !jobs.some(function (k, n) { return n > at && (k.q === f || k.a === f); })) { opened.get(f).then(function (d) { d.close(); }).catch(function () {}); opened.delete(f); } }); }
    function tidy() { docs = []; }
    function btn(a, icon, label, cls, more) { return '<button type="button" class="rb-b' + (cls ? ' ' + cls : '') + '" data-i="' + a + '"' + (more || '') + '>' + (icon ? ic(icon) + (label ? ' ' : '') : '') + label + '</button>'; }
    function err(t) { var e = w.foot.querySelector('.rb-err'); if (e) e.textContent = t || ''; }

    /* ---------- step 1: the files, and where they come from ---------- */
    var SCHEME = /mark|scheme|answer|solution|\bms\b|_ms/i;
    function bare(n) { return n.toLowerCase().replace(/\.pdf$/, '').replace(/mark(ing)?|schemes?|answers?|solutions?|questions?|question|paper|\bms\b|\bqp\b|[^a-z0-9]+/g, ''); }
    function add(list) {
      list.forEach(function (f) { if (!/\.pdf$/i.test(f.name) && f.type !== 'application/pdf') return err(f.name + ' is not a PDF.'); if (f.size > MAX) return err(f.name + ' is larger than 60 MB.'); if (!files.some(function (k) { return k.name === f.name && k.size === f.size; })) files.push(f); });
      var A = files.filter(function (f) { return SCHEME.test(f.name); }), Q = files.filter(function (f) { return A.indexOf(f) < 0; }); if (!Q.length && files.length) { Q = files; A = []; }
      jobs = Q.map(function (q) { var was = jobs.filter(function (j) { return j.q === q; })[0]; return was || { q: q, a: A.filter(function (a) { return bare(a.name) === bare(q.name); })[0] || (Q.length === 1 && A.length === 1 ? A[0] : null) }; }); step1(); ahead(0);
    }
    function step1() {
      var opts = function (L, v) { return L.map(function (l) { return '<option value="' + esc(l[0]) + '"' + (String(l[0]) === String(v) ? ' selected' : '') + '>' + esc(l[1]) + '</option>'; }).join(''); };
      w.main.innerHTML = '<label class="bi-drop">' + ic('fa-file-arrow-up') + 'Drop your PDFs here, or press to choose<small>Questions and marking schemes together. You can add many at once.</small><input type="file" accept="application/pdf,.pdf" multiple></label>' +
        (jobs.length ? '<div class="rb-f"><b>Your papers</b>' + jobs.map(function (j, i) { return '<div class="bi-job"><b>' + ic('fa-file-pdf') + ' ' + esc(j.q.name) + '</b><select data-pair="' + i + '" aria-label="Marking scheme for ' + esc(j.q.name) + '"><option value="">Answers are in the same file, or there are none</option>' + files.map(function (f, k) { return f === j.q ? '' : '<option value="' + k + '"' + (j.a === f ? ' selected' : '') + '>Marking scheme: ' + esc(f.name) + '</option>'; }).join('') + '</select>' + btn('rm', 'fa-xmark', '', 'sm', ' data-n="' + i + '" aria-label="Take out ' + esc(j.q.name) + '"') + '</div>'; }).join('') + '</div>' : '') +
        '<div class="rb-2"><div class="rb-f"><label for="biY">' + (o.word || 'Year') + '</label><select id="biY" data-set="year">' + opts(o.years.map(function (y) { return [y, (o.word || 'Year') + ' ' + y]; }), set.year) + '</select></div>' + (o.boards.length > 1 ? '<div class="rb-f"><label for="biB">Exam board</label><select id="biB" data-set="board">' + opts(o.boards, set.board) + '</select></div>' : '') + '</div>' +
        '<div class="rb-f"><label for="biT">Topic</label><input id="biT" data-set="topic" maxlength="80" list="biTL" placeholder="Leave empty and each question gets its own topic" value="' + esc(set.topic) + '"><datalist id="biTL">' + topics().map(function (t) { return '<option value="' + esc(t) + '"></option>'; }).join('') + '</datalist></div>' +
        '<div class="rb-f"><b>Who wrote these questions?</b><label class="rb-tick"><input type="radio" name="biO" data-set="own" value="1"' + (set.own === '1' ? ' checked' : '') + '><span>We did. They can carry the Paisley Studio name alone</span></label><label class="rb-tick" style="margin-top:.4rem"><input type="radio" name="biO" data-set="own" value="0"' + (set.own === '0' ? ' checked' : '') + '><span>Someone else, such as a publisher or an exam board</span></label></div>' +
        (set.own === '0' ? '<div class="rb-f"><label for="biS">Their name</label><input id="biS" data-set="source" maxlength="80" placeholder="Printed under each of their questions" value="' + esc(set.source) + '"></div><label class="rb-tick"><input type="checkbox" data-set="ok"' + (set.ok ? ' checked' : '') + '><span>Their licence lets us store these questions and give them to our students.</span></label>' : '');
      w.foot.innerHTML = '<span class="rb-err" role="alert"></span>' + btn('close', '', 'Cancel') + btn('go', 'fa-wand-magic-sparkles', 'Read the questions', 'go', jobs.length ? '' : ' disabled');
      var d = w.main.querySelector('.bi-drop'); ['dragover', 'dragleave', 'drop'].forEach(function (n) { d.addEventListener(n, function (e) { e.preventDefault(); d.classList.toggle('over', n === 'dragover'); if (n === 'drop') add([].slice.call(e.dataTransfer.files)); }); });
      d.querySelector('input').onchange = function () { add([].slice.call(this.files)); };
    }
    function topics() { return R.topicsOf(o.subjectId).concat((o.topics || []).filter(function (t) { return R.topicsOf(o.subjectId).indexOf(t) < 0; })); }
    /* Reading: every file keeps its own count, also while it is read ahead, and the ring shows the two of this paper together. */
    function sayOf(f) { return function (t, k) { var p = prog.get(f) || { t: '', k: 0 }; if (t) p.t = t; if (k !== undefined) p.k = Math.max(p.k, k); prog.set(f, p); tell(); }; }
    function tell() { if (!wheel || !now0.length) return; var P = now0.map(function (f) { return prog.get(f) || { t: '', k: 0 }; }), slow = P.slice().sort(function (a, b) { return a.k - b.k; })[0]; wheel.say(slow.t, P.reduce(function (a, p) { return a + p.k; }, 0) / P.length * 0.98); }
    function reading(j) { now0 = [j.q].concat(j.a ? [j.a] : []); wheel = global.ResourceBank.ring(w, 'Reading your paper', { note: j.q.name, stop: 'Cancel', onstop: function () { run++; rest(); step1(); } }); tell(); }
    function rest() { wheel = null; now0 = []; global.ResourceBank.calm(w); }

    /* ---------- step 2: read one paper and show every cut ---------- */
    var J = null, at = 0, cutting = null, eye = null;
    async function begin(i) {
      at = i; tidy(); reading(jobs[i]); var me = ++run;
      try {
        ahead(i); var two = await Promise.all([ready(jobs[i].q), jobs[i].a ? ready(jobs[i].a) : null]), q = two[0], a = two[1]; if (dead || me !== run) return;
        var f = R.find(q.pages, false), g = null, ad = a, T = []; if (a || f.turn) { sayOf((a || q).file)('Reading the marking scheme'); await ruled(a || q); if (dead || me !== run) return; T = R.table((a || q).pages); }
        if (T.length) { ad = a || q; g = { qs: T }; } else if (a) { var HD = a.pages.map(R.header); g = R.find(HD.some(Boolean) ? a.pages.map(function (p, k) { return { w: p.w, h: p.h, items: HD[k] ? p.items.filter(function (t) { return t.y > HD[k].mid; }) : [] }; }) : a.pages, true); } else if (f.turn) { ad = q; g = R.find(q.pages.map(function (p, k) { return k < f.turn.page ? { w: p.w, h: p.h, items: [] } : k > f.turn.page ? p : { w: p.w, h: p.h, items: p.items.filter(function (t) { return t.y > f.turn.y + 6; }) }; }), true); }
        var none = !f.qs.length; if (none) f.qs = q.pages.map(function (p, k) { var parts = [{ page: k, y0: 0, y1: p.h }], t = R.textIn(q.pages, parts); return { n: k + 1, marks: R.marksOf(t), text: t, parts: parts, hide: [] }; });
        J = { q: q, ad: ad, none: none, table: T.length > 0, ans: g ? g.qs : [], items: f.qs.map(function (k) { return { n: k.n, marks: k.marks, text: k.text, parts: k.parts, hide: k.hide, box: k.box, topic: set.topic || R.topic(o.subjectId, k.text), set: !!set.topic, on: true }; }) };
        J.items.forEach(function (k) { k.ans = J.ans.filter(function (z) { return z.n === k.n; })[0] || null; if (k.ans && k.ans.rows && k.ans.marks && (!k.marks || q.scan)) k.marks = k.ans.marks; same(k); }); review(); ahead(i + 1); prepare(J);
      } catch (e) { console.error('pdf questions:', e); if (dead || me !== run) return; rest(); w.main.innerHTML = '<div class="rb-none">' + esc(e.message || 'This PDF could not be read.') + '</div>'; w.foot.innerHTML = btn('back', 'fa-arrow-left', 'Back to the files') + (at + 1 < jobs.length ? btn('skip', '', 'Skip this paper', 'go') : ''); }
    }
    /* Do the numbers, letters and marks of the question and its answer agree? */
    function check(k) { return !k.on || !k.ans ? (k.on && J.ans.length ? 'No answer with this number' : '') : k.ans.rows ? R.agree(R.split(J.q.pages, k), k.ans) : ''; }
    function totals() { if (!J.table) return ''; var K = J.items.filter(function (k) { return k.on; }), bad = K.filter(check).length, a = K.reduce(function (z, k) { return z + (k.marks || 0); }, 0), b = K.reduce(function (z, k) { return z + (k.ans && k.ans.marks || 0); }, 0); return bad ? ' ' + plural(bad, 'question') + ' to check, marked in yellow.' : a === b ? ' Every number and letter matches: ' + a + ' marks in both.' : ' The questions have ' + a + ' marks and the scheme has ' + b + '.'; }
    function same(k) { k.mark = mark(k.text); k.dup = !!k.mark && !!o.had[k.mark]; if (k.dup) k.on = false; }
    function review() {
      var n = J.items.length, m = J.items.filter(function (k) { return !k.ans; }).length; cutting = null; rest();
      w.main.innerHTML = '<div class="rb-top"><div><h3>' + esc(jobs[at].q.name) + (jobs.length > 1 ? ' (' + (at + 1) + ' of ' + jobs.length + ')' : '') + '</h3><p>' + (J.none ? 'No question numbers were found, so each page is one question. Use Cut to divide them.' : plural(n, 'question') + ' found' + (J.ans.length ? ', ' + (n - m) + ' with an answer' : '. There was no marking scheme') + '.' + totals() + ' Look them over before you save.') + '</p></div></div><div data-qs>' + J.items.map(card).join('') + '</div><datalist id="biTL">' + topics().map(function (t) { return '<option value="' + esc(t) + '"></option>'; }).join('') + '</datalist>';
      foot(); watch();
    }
    function foot() { var n = J.items.filter(function (k) { return k.on; }).length; w.foot.innerHTML = '<span class="rb-err" role="alert"></span>' + btn('back', 'fa-arrow-left', 'Back to the files') + btn('see', 'fa-eye', 'Preview', '', n ? '' : ' disabled') + btn('save', 'fa-check', 'Save ' + plural(n, 'question'), 'go', n ? '' : ' disabled'); }
    function card(k, i) {
      return '<article class="bi-q' + (k.on ? '' : ' out') + '" data-k="' + i + '"><header><b>' + (i + 1) + '</b><label><input type="checkbox" data-e="on"' + (k.on ? ' checked' : '') + '> Keep</label><label>Marks <input type="number" min="0" max="100" data-e="marks" value="' + (k.marks || '') + '"></label><label style="flex:1 1 190px">Topic <input data-e="topic" maxlength="80" list="biTL" style="flex:1;min-width:0" value="' + esc(k.topic) + '"></label>' + (k.dup ? '<span class="rb-tag amber">Already in the bank</span>' : '') + (check(k) ? '<span class="rb-tag amber">' + ic('fa-triangle-exclamation') + ' ' + esc(check(k)) + '</span>' : '') + '<span class="sp"></span>' + btn('cut', 'fa-scissors', 'Cut', 'sm', ' title="Divide this into two questions"') + (i ? btn('join', 'fa-link', 'Join to the one above', 'sm') : '') + '</header>' +
        '<div class="bi-two"><div data-pq><div class="bi-wait"></div></div><div><h4>Answer <select data-e="ans" aria-label="Answer for question ' + (i + 1) + '"><option value="">None</option>' + J.ans.map(function (a, z) { return '<option value="' + z + '"' + (k.ans === a ? ' selected' : '') + '>Number ' + a.n + (a.rows ? ', ' + plural(a.rows.length, 'row') : ' in the scheme') + '</option>'; }).join('') + '</select></h4><div data-pa>' + (k.ans ? '<div class="bi-wait"></div>' : '<p class="rb-soft">No answer yet. You can still save it.</p>') + '</div></div></div></article>';
    }
    /* Pictures are cut only when they come near the screen, one after another. */
    var queue = Promise.resolve();
    function watch() { if (eye) eye.disconnect(); eye = new IntersectionObserver(function (E) { E.forEach(function (e) { if (e.isIntersecting) { eye.unobserve(e.target); paint(e.target); } }); }, { root: w.main, rootMargin: '900px' }); w.main.querySelectorAll('.bi-q').forEach(function (c) { eye.observe(c); }); }
    function pics(k) { return queue = queue.then(async function () { if (dead) return; if (!k.pics) { var B = R.split(J.q.pages, k), T = k.ans && k.ans.rows; B.forEach(function (b) { var m = !T || !b.l ? 0 : T.reduce(function (a, r) { return a + (r.l.indexOf(b.l) === 0 ? r.m : 0); }, 0); if (m) b.m = m; }); var P = [].concat.apply([], B.map(function (b) { return b.parts.map(function (p, i) { return { page: p.page, y0: p.y0, y1: p.y1, l: i ? '' : b.l, m: i ? 0 : b.m }; }); })); k.pics = await cut(J.q, { parts: P, hide: k.hide, box: k.box }); }
      var A = k.ans; if (A && A.rows && !A.done) { for (var r of A.rows) { r.ap = await cut(J.ad, { parts: r.a }); r.pp = r.p.length ? await cut(J.ad, { parts: r.p }) : []; } A.done = 1; } else if (A && !A.rows && !A.pics) A.pics = await cut(J.ad, A); }).catch(function (e) { console.error('cut:', e); k.pics = k.pics || []; }); }
    /* While the questions are looked over, every picture is made ready, so saving only has to send them. */
    async function prepare(mine) { for (var n = 0; n < mine.items.length; n++) { if (dead || J !== mine || w.busy) return; await pics(mine.items[n]); await new Promise(function (r) { setTimeout(r, 0); }); } }
    function paint(c) { var k = J.items[Number(c.dataset.k)]; pics(k).then(function () { if (!c.isConnected) return; c.querySelector('[data-pq]').innerHTML = shown(k.pics) || '<p class="rb-soft">This cut is empty.</p>'; if (k.ans) c.querySelector('[data-pa]').innerHTML = (k.ans.rows ? global.ResourceBank.rows(k.ans.rows.map(view), 1.15, Number(c.dataset.k) + 1) : shown(k.ans.pics || [])) || '<p class="rb-soft">This cut is empty.</p>'; }); }
    function view(r) { return { l: r.l, m: r.m, k: r.k, more: r.more, a: r.ap || [], p: r.pp || [] }; }
    function shown(P) { return P.map(function (p, i) { return (p.l ? '<div class="bi-l">Part ' + esc(p.l) + (p.m ? ', ' + plural(p.m, 'mark') : '') + '</div>' : '') + '<div class="bi-pic"><img src="' + p.url + '" width="' + Math.round(p.w * 1.25) + '" alt="" data-p="' + i + '"></div>'; }).join(''); }
    function redo() { var y = w.main.scrollTop; review(); w.main.scrollTop = y; }
    function apart(k, i, pic, f) {
      var p = k.pics[pic], y = p.y0 + p.h * f, P = k.parts, part = 0; P.forEach(function (z, n) { if (z.page === p.page && y >= z.y0 && y <= z.y1) part = n; }); var one = P.slice(0, part).concat({ page: P[part].page, y0: P[part].y0, y1: y }), two = [{ page: P[part].page, y0: y, y1: P[part].y1 }].concat(P.slice(part + 1));
      var b = { n: 0, parts: two, hide: k.hide, box: k.box, on: true, ans: null }; k.parts = one; k.pics = null; [k, b].forEach(function (z) { z.text = R.textIn(J.q.pages, z.parts); z.marks = R.marksOf(z.text); z.topic = set.topic || R.topic(o.subjectId, z.text) || k.topic; same(z); });
      var num = b.text.match(/^\W*(?:question\s*)?(\d{1,3})\b/i); if (num) { b.n = +num[1]; b.ans = J.ans.filter(function (a) { return a.n === b.n; })[0] || null; } J.items.splice(i + 1, 0, b); redo();
    }

    w.ov.addEventListener('input', function (e) {
      var t = e.target; if (t.dataset.set) { set[t.dataset.set] = t.type === 'checkbox' ? t.checked : t.value; if (t.dataset.set === 'own') step1(); } if (t.dataset.pair) jobs[Number(t.dataset.pair)].a = t.value === '' ? null : files[Number(t.value)];
      var c = t.closest('.bi-q'), k = c && J.items[Number(c.dataset.k)]; if (!k || !t.dataset.e) return; if (t.dataset.e === 'on') { k.on = t.checked; c.classList.toggle('out', !k.on); foot(); } if (t.dataset.e === 'marks') k.marks = Math.max(0, Math.min(100, Math.round(Number(t.value) || 0))); if (t.dataset.e === 'topic') { k.topic = t.value.trim(); k.set = !!k.topic; }
      if (t.dataset.e === 'ans') { k.ans = t.value === '' ? null : J.ans[Number(t.value)]; c.querySelector('[data-pa]').innerHTML = k.ans ? '<div class="bi-wait"></div>' : '<p class="rb-soft">No answer yet. You can still save it.</p>'; paint(c); }
    });
    w.ov.addEventListener('mousemove', function (e) { if (cutting === null) return; w.main.querySelectorAll('.bi-line').forEach(function (l) { l.remove(); }); var g = e.target.closest('.bi-cut .bi-pic'); if (!g) return; var l = document.createElement('div'); l.className = 'bi-line'; l.style.top = e.clientY - g.getBoundingClientRect().top + 'px'; g.appendChild(l); });
    w.ov.addEventListener('click', async function (e) {
      var pic = e.target.closest('.bi-cut img'), c = e.target.closest('.bi-q'), i = c ? Number(c.dataset.k) : -1; if (pic && cutting === i) { var r = pic.getBoundingClientRect(); return apart(J.items[i], i, Number(pic.dataset.p), Math.max(0.02, Math.min(0.98, (e.clientY - r.top) / r.height))); }
      var t = e.target.closest('[data-i]'); if (!t || t.disabled) return; var a = t.dataset.i;
      if (a === 'close') return w.close(); if (a === 'rm') { var j = jobs[Number(t.dataset.n)]; files = files.filter(function (f) { return f !== j.q && f !== j.a; }); jobs = jobs.filter(function (k) { return k !== j; }); return step1(); }
      if (a === 'go') { if (set.own === '0' && !set.source.trim()) return err('Type the name of whoever wrote them.'); if (set.own === '0' && !set.ok) return err('Tick the box to confirm their licence allows this.'); if (!set.year) set.year = String(o.years[0]); return begin(0); }
      if (a === 'back') { tidy(); J = null; return step1(); } if (a === 'skip') return begin(at + 1);
      if (a === 'join') { var up = J.items[i - 1], k = J.items[i]; up.parts = up.parts.concat(k.parts).reduce(function (L, p) { var z = L[L.length - 1]; if (z && z.page === p.page && Math.abs(z.y1 - p.y0) < 14) z.y1 = p.y1; else L.push({ page: p.page, y0: p.y0, y1: p.y1 }); return L; }, []); up.hide = (up.hide || []).slice(); up.text += '\n' + k.text; up.marks += k.marks; up.pics = null; up.ans = up.ans || k.ans; same(up); J.items.splice(i, 1); return redo(); }
      if (a === 'cut') { var on = cutting !== i; w.main.querySelectorAll('.bi-cut,.bi-line').forEach(function (z) { z.classList.remove('bi-cut'); if (z.classList.contains('bi-line')) z.remove(); }); cutting = on ? i : null; if (on) { c.querySelector('[data-pq]').classList.add('bi-cut'); global.PaisleyUI && PaisleyUI.toast('Press on the question where the next one starts', 'info'); } return; }
      if (a === 'see') { t.disabled = true; var Q = J.items.filter(function (k) { return k.on; }); for (var qi = 0; qi < Q.length; qi++) { t.textContent = 'Preparing ' + (qi + 1) + ' of ' + Q.length; await pics(Q[qi]); } foot();
        return global.ResourceBank.preview({ title: jobs[at].q.name.replace(/\.pdf$/i, ''), subjectId: o.subjectId, subjectName: o.subjectName, year: Number(set.year), board: set.board, questions: Q.map(function (k) { return { id: '', pics: k.pics, apics: k.ans && k.ans.pics || [], arows: k.ans && k.ans.rows ? k.ans.rows.map(view) : [], source: set.own === '1' ? '' : set.source.trim(), room: 0, parts: [{ t: '', m: k.marks || 0, a: '', s: [] }] }; }) }); }
      if (a === 'save') return save();
    });

    /* ---------- step 3: save ---------- */
    async function save() {
      var keep = J.items.filter(function (k) { return k.on; }), db = firebase.firestore(), now = firebase.firestore.FieldValue.serverTimestamp(), ref = db.collection('resourceBank').doc(), base = 'resource-files/' + o.subjectId + '/rb_' + ref.id + '/', put = [], n = 0; if (eye) eye.disconnect(); wheel = global.ResourceBank.ring(w, 'Saving your questions', { note: 'Getting ready' }); w.busy = true; var part = {}, sent = 0, ring = wheel;
      function moved() { var k = 0; Object.keys(part).forEach(function (i) { k += Math.min(1, part[i][0] / part[i][1]); }); ring.say(sent + ' of ' + plural(keep.length, 'question'), k / keep.length * 0.95); }
      async function up(path, blob) { var r = firebase.storage().ref(base + path); await r.put(blob, { contentType: blob.type || 'application/pdf', cacheControl: 'private, max-age=31536000' }); put.push(base + path); return { url: await r.getDownloadURL(), path: base + path }; }
      async function all(P, name, i0) { return Promise.all(P.map(async function (p, i) { var u = await up(name + '_' + i + (p.blob.type === 'image/png' ? '.png' : '.jpg'), p.blob); part[i0][0]++; moved(); return Object.assign({ url: u.url, path: u.path, w: p.w, h: p.h }, p.l ? { l: p.l, m: p.m } : {}); })); }
      try {
        var rows = [], own = set.own === '1', src = own ? '' : set.source.trim();
        var files1 = Promise.all([up('questions.pdf', jobs[at].q)].concat(jobs[at].a ? [up('marking_scheme.pdf', jobs[at].a)] : [])); files1.catch(function () {});
        await many(keep, 8, async function (k, i) {
          await pics(k); if (!k.pics.length) { sent++; part[i] = [1, 1]; return moved(); } part[i] = [0, 1 + k.pics.length + (k.ans ? k.ans.rows ? k.ans.rows.reduce(function (a, r) { return a + (r.ap || []).length + (r.pp || []).length; }, 0) : (k.ans.pics || []).length : 0)];
          var both = await Promise.all([all(k.pics, 'q' + i, i), k.ans && !k.ans.rows ? all(k.ans.pics || [], 'a' + i, i) : [], k.ans && k.ans.rows ? Promise.all(k.ans.rows.map(async function (r, z) { var c = await Promise.all([all(r.ap || [], 'a' + i + '_' + z, i), all(r.pp || [], 'p' + i + '_' + z, i)]); return Object.assign({ l: r.l, m: r.m, a: c[0], p: c[1] }, r.k ? { k: r.k } : {}, r.more ? { more: true } : {}); })) : []]); n++;
          sent++; part[i][0]++; moved(); rows.push({ importId: ref.id, subjectId: o.subjectId, subjectName: o.subjectName, board: set.board, year: Number(set.year), topic: k.topic || 'Other questions', text: k.text.slice(0, 12000), marks: k.marks || 0, order: i + 1, room: Math.max(0, Math.min(150, (k.pics[k.pics.length - 1].rest || 0) - 14)), pics: both[0], apics: both[1], arows: both[2], atext: k.ans ? k.ans.text.slice(0, 6000) : '', own: own, source: src, mark: k.mark || '', assigned: !!(k.set && k.topic), tutors: false, createdBy: o.uid, createdAt: now });
        }); rows.sort(function (x, y) { return x.order - y.order; });
        if (!rows.length) throw new Error('There was nothing to save.'); ring.say('Finishing', 0.97); files1 = await files1;
        for (var b = 0; b < rows.length; b += 200) { var B = db.batch(); rows.slice(b, b + 200).forEach(function (r) { B.set(db.collection('bankQuestions').doc(), r); }); await B.commit(); }
        await ref.set({ kind: 'import', subjectId: o.subjectId, subjectName: o.subjectName, board: set.board, year: Number(set.year), title: jobs[at].q.name.replace(/\.pdf$/i, '').slice(0, 120), own: own, source: src, count: rows.length, marks: rows.reduce(function (a, r) { return a + r.marks; }, 0), topics: rows.map(function (r) { return r.topic; }).filter(function (t, i, L) { return L.indexOf(t) === i; }).slice(0, 60), files: files1.map(function (f) { return f.path; }), order: 70, tutors: false, createdBy: o.uid, createdAt: now, updatedAt: now });
        rows.forEach(function (r) { if (r.mark) o.had[r.mark] = 1; }); saved += rows.length; await ring.done(plural(rows.length, 'question') + ' saved'); w.busy = false; J.items.forEach(function (k) { (k.pics || []).concat(k.ans && k.ans.pics || []).forEach(function (p) { URL.revokeObjectURL(p.url); }); });
        letGo(jobs[at]); if (at + 1 < jobs.length) begin(at + 1); else w.close();
      } catch (e) {
        console.error('save questions:', e); w.busy = false; put.forEach(function (p) { firebase.storage().ref(p).delete().catch(function () {}); }); firebase.firestore().collection('bankQuestions').where('importId', '==', ref.id).get().then(function (s) { s.docs.forEach(function (d) { d.ref.delete(); }); }).catch(function () {});
        review(); err(e.code === 'permission-denied' || e.code === 'storage/unauthorized' ? 'You do not have permission to save here.' : 'Not saved: ' + (e.message || 'check your connection and try again.'));
      }
    }
    step1();
  }
  global.BankImport = { open: open, _: { openPdf: openPdf, cut: cut, mark: mark, rules: rules, lie: lie, spun: spun } };
})(window);
