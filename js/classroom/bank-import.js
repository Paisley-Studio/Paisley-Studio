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

  /* ---------- one PDF ---------- */
  async function openPdf(file, say) {
    if (!global.pdfjsLib) await script(PDFJS + 'pdf.min.js', 'The PDF reader'); pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.js';
    var pdf; try { pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise; } catch (e) { throw new Error(/password/i.test(e.name + e.message) ? file.name + ' is locked with a password. Save a copy without one and try again.' : file.name + ' could not be opened. It may be damaged.'); }
    var pages = [], poor = [], cache = [];
    for (var p = 1; p <= pdf.numPages; p++) {
      say('Reading ' + file.name + ', page ' + p + ' of ' + pdf.numPages); var page = await pdf.getPage(p), v = page.getViewport({ scale: 1 }), t = await page.getTextContent();
      var items = t.items.filter(function (i) { return i.str && i.str.trim(); }).map(function (i) { var m = pdfjsLib.Util.transform(v.transform, i.transform), h = Math.hypot(m[2], m[3]) || i.height || 10; return { s: i.str, x: m[4], y: m[5] - h * 0.92, w: i.width, h: h * 1.2 }; });
      pages.push({ w: v.width, h: v.height, items: items }); var letters = items.map(function (i) { return i.s; }).join(''); if (letters.replace(/[^\x20-\x7e]/g, '').length < 25) poor.push(p - 1);
    }
    async function canvas(i) {
      var hit = cache.filter(function (c) { return c.i === i; })[0]; if (hit) return hit.c; var pg = await pdf.getPage(i + 1), vp = pg.getViewport({ scale: Z }), c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height); var x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); await pg.render({ canvasContext: x, viewport: vp }).promise;
      cache.push({ i: i, c: c }); if (cache.length > 3) { var old = cache.shift(); old.c.width = 0; } return c;
    }
    var doc = { file: file, pages: pages, canvas: canvas, read: 0, close: function () { cache.forEach(function (c) { c.c.width = 0; }); cache = []; pdf.destroy(); } };
    if (poor.length) await ocr(doc, poor, say); return doc;
  }
  /* A scanned page: its words are read from the picture. */
  async function ocr(doc, list, say) {
    var full = []; for (var i of list) { var c = await doc.canvas(i), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, ink = 0; for (var k = 0; k < d.length; k += 160) if (d[k] < 160) ink++; if (ink > d.length / 160 * 0.002) full.push(i); } if (!full.length) return;
    say('This is a scan. Loading the text reader'); if (!global.Tesseract) await script(OCR, 'The text reader for scans'); var w = await Tesseract.createWorker('eng');
    try { for (var n = 0; n < full.length; n++) { say('Reading scanned page ' + (n + 1) + ' of ' + full.length); var r = await w.recognize(await doc.canvas(full[n])); doc.pages[full[n]].items = (r.data.words || []).filter(function (k) { return k.confidence > 35 && k.text.trim(); }).map(function (k) { return { s: k.text, x: k.bbox.x0 / Z, y: k.bbox.y0 / Z, w: (k.bbox.x1 - k.bbox.x0) / Z, h: (k.bbox.y1 - k.bbox.y0) / Z }; }); doc.read++; } } finally { await w.terminate(); }
  }
  /* The part of the page a question stands on, with the old number painted over and the empty edges cut off. */
  async function cut(doc, q) {
    var out = [];
    for (var pi = 0; pi < q.parts.length; pi++) {
      var p = q.parts[pi], src = await doc.canvas(p.page), y0 = Math.max(0, Math.floor(p.y0 * Z)), h = Math.min(src.height, Math.ceil(p.y1 * Z)) - y0; if (h < 8) continue;
      var c = document.createElement('canvas'); c.width = src.width; c.height = h; var x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(src, 0, y0, src.width, h, 0, 0, src.width, h); x.fillStyle = '#fff';
      (q.hide || []).forEach(function (k) { if (k.page === p.page) x.fillRect(k.x * Z, k.y * Z - y0, k.w * Z, k.h * Z); });
      var d = x.getImageData(0, 0, c.width, h).data, a = [c.width, h, -1, -1]; for (var yy = 0; yy < h; yy += 2) for (var xx = 0; xx < c.width; xx += 2) { var o = (yy * c.width + xx) * 4; if (d[o] < 225 || d[o + 1] < 225 || d[o + 2] < 225) { if (xx < a[0]) a[0] = xx; if (xx > a[2]) a[2] = xx; if (yy < a[1]) a[1] = yy; if (yy > a[3]) a[3] = yy; } }
      if (a[2] < 0 || a[3] - a[1] < 6) continue; out.push({ c: c, c0: h, a: a, part: pi, top: y0 });
    }
    var left = Math.min.apply(null, out.map(function (o) { return o.a[0]; })), right = Math.max.apply(null, out.map(function (o) { return o.a[2]; }));
    return Promise.all(out.map(async function (o) {
      var X = Math.max(0, left - 6), Y = Math.max(0, o.a[1] - 6), w = Math.min(o.c.width, right + 8) - X, h = Math.min(o.c.height, o.a[3] + 8) - Y, c = document.createElement('canvas'); c.width = w; c.height = h; var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(o.c, X, Y, w, h, 0, 0, w, h);
      function blob(t, k) { return new Promise(function (ok) { c.toBlob(ok, t, k); }); } var png = await blob('image/png'), jpg = png.size > 90000 ? await blob('image/jpeg', 0.9) : null, b = jpg && jpg.size < png.size * 0.8 ? jpg : png; c.width = 0; o.c.width = 0;
      return { blob: b, url: URL.createObjectURL(b), w: Math.round(w / Z * 10) / 10, h: Math.round(h / Z * 10) / 10, part: o.part, y0: (o.top + Y) / Z, rest: Math.round((o.c0 - o.a[3]) / Z) };
    }));
  }

  var CSS = '.bi-drop{display:block;border:2px dashed var(--brand,#55BFB3);border-radius:10px;background:var(--paper,#F1F9F7);padding:1.6rem 1rem;text-align:center;cursor:pointer;font-weight:700;margin-bottom:1rem}.bi-drop.over,.bi-drop:hover{background:var(--sage,#E5F2EF)}.bi-drop:focus-within{outline:2px solid var(--brand,#55BFB3);outline-offset:2px}.bi-drop i{font-size:1.5rem;color:var(--brand-deep,#245F5A);display:block;margin-bottom:.4rem}.bi-drop small{display:block;margin-top:.25rem;font-weight:600;color:var(--muted,#5A6E6A)}.bi-drop input{position:absolute;opacity:0;pointer-events:none}.bi-job{display:grid;grid-template-columns:1fr 1fr auto;gap:.6rem;align-items:center;border:1px solid var(--line,#D5E4E0);border-radius:8px;padding:.6rem .7rem;margin-bottom:.5rem;font-size:.86rem}.bi-job b{overflow-wrap:anywhere}.bi-job select{width:100%}' +
    '.bi-q{border:1px solid var(--line,#D5E4E0);border-radius:10px;margin-bottom:.8rem;background:var(--surface,#fff)}.bi-q.out{opacity:.5}.bi-q>header{display:flex;flex-wrap:wrap;gap:.5rem;align-items:center;padding:.6rem .8rem;border-bottom:1px solid var(--line,#D5E4E0)}.bi-q>header b{width:28px;height:28px;display:grid;place-items:center;border-radius:6px;background:var(--brand-deep,#245F5A);color:#fff;font-size:.82rem}.bi-q>header label{display:inline-flex;align-items:center;gap:.35rem;font-size:.8rem;font-weight:700}.bi-q>header input[type=number]{width:62px}.bi-q>header .sp{flex:1}.bi-two{display:grid;grid-template-columns:3fr 2fr}.bi-two>div{padding:.8rem;min-width:0}.bi-two>div+div{border-left:1px solid var(--line,#D5E4E0);background:var(--paper,#F1F9F7)}.bi-two h4{margin:0 0 .5rem;font-size:.8rem;font-weight:700;color:var(--muted,#5A6E6A);display:flex;align-items:center;gap:.5rem;flex-wrap:wrap}.bi-two img{display:block;max-width:100%;height:auto;background:#fff}.bi-wait{height:90px;border-radius:8px;background:var(--sage,#E5F2EF)}.bi-cut img{cursor:crosshair;outline:2px solid var(--brand,#55BFB3)}.bi-pic{position:relative}.bi-line{position:absolute;left:0;right:0;border-top:2px dashed #b8362a;pointer-events:none}.bi-bar{height:8px;border-radius:4px;background:var(--sage,#E5F2EF);overflow:hidden;margin-top:.8rem}.bi-bar div{height:100%;width:0;background:var(--brand,#55BFB3)}@media(max-width:760px){.bi-two{grid-template-columns:1fr}.bi-two>div+div{border-left:0;border-top:1px solid var(--line,#D5E4E0)}.bi-job{grid-template-columns:1fr}}';
  function style() { if (document.getElementById('bi-css')) return; var s = document.createElement('style'); s.id = 'bi-css'; s.textContent = CSS; document.head.appendChild(s); }

  function open(o) {
    style(); var w = global.ResourceBank.window('Upload questions from PDF', true), files = [], jobs = [], set = { year: String(o.year || ''), board: o.board || o.boards[0][0], topic: '', own: '1', source: '', ok: false }, dead = false, docs = [], saved = 0;
    w.onclose = function () { dead = true; tidy(); if (saved) o.done(saved); };
    function tidy() { docs.forEach(function (d) { d.close(); }); docs = []; }
    function btn(a, icon, label, cls, more) { return '<button type="button" class="rb-b' + (cls ? ' ' + cls : '') + '" data-i="' + a + '"' + (more || '') + '>' + (icon ? ic(icon) + (label ? ' ' : '') : '') + label + '</button>'; }
    function err(t) { var e = w.foot.querySelector('.rb-err'); if (e) e.textContent = t || ''; }

    /* ---------- step 1: the files, and where they come from ---------- */
    var SCHEME = /mark|scheme|answer|solution|\bms\b|_ms/i;
    function bare(n) { return n.toLowerCase().replace(/\.pdf$/, '').replace(/mark(ing)?|schemes?|answers?|solutions?|questions?|question|paper|\bms\b|\bqp\b|[^a-z0-9]+/g, ''); }
    function add(list) {
      list.forEach(function (f) { if (!/\.pdf$/i.test(f.name) && f.type !== 'application/pdf') return err(f.name + ' is not a PDF.'); if (f.size > MAX) return err(f.name + ' is larger than 60 MB.'); if (!files.some(function (k) { return k.name === f.name && k.size === f.size; })) files.push(f); });
      var A = files.filter(function (f) { return SCHEME.test(f.name); }), Q = files.filter(function (f) { return A.indexOf(f) < 0; }); if (!Q.length && files.length) { Q = files; A = []; }
      jobs = Q.map(function (q) { var was = jobs.filter(function (j) { return j.q === q; })[0]; return was || { q: q, a: A.filter(function (a) { return bare(a.name) === bare(q.name); })[0] || (Q.length === 1 && A.length === 1 ? A[0] : null) }; }); step1();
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
    function working(t) { w.main.innerHTML = '<div class="rb-none"><i class="fas fa-spinner fa-spin" aria-hidden="true"></i> <span data-say>' + esc(t) + '</span><div class="bi-bar"><div></div></div></div>'; w.foot.innerHTML = ''; }
    function say(t, k) { var e = w.main.querySelector('[data-say]'); if (e) e.textContent = t; if (k !== undefined && w.main.querySelector('.bi-bar div')) w.main.querySelector('.bi-bar div').style.width = Math.round(k * 100) + '%'; }

    /* ---------- step 2: read one paper and show every cut ---------- */
    var J = null, at = 0, cutting = null, eye = null;
    async function begin(i) {
      at = i; tidy(); working('Opening ' + jobs[i].q.name);
      try {
        var q = await openPdf(jobs[i].q, say), a = null; docs.push(q); if (dead) return tidy(); if (jobs[i].a) { a = await openPdf(jobs[i].a, say); docs.push(a); } if (dead) return tidy();
        var f = R.find(q.pages, false), g = null, ad = a; if (a) g = R.find(a.pages, true); else if (f.turn) { ad = q; g = R.find(q.pages.map(function (p, k) { return k < f.turn.page ? { w: p.w, h: p.h, items: [] } : k > f.turn.page ? p : { w: p.w, h: p.h, items: p.items.filter(function (t) { return t.y > f.turn.y + 6; }) }; }), true); }
        var none = !f.qs.length; if (none) f.qs = q.pages.map(function (p, k) { var parts = [{ page: k, y0: 0, y1: p.h }], t = R.textIn(q.pages, parts); return { n: k + 1, marks: R.marksOf(t), text: t, parts: parts, hide: [] }; });
        J = { q: q, ad: ad, none: none, ans: g ? g.qs : [], items: f.qs.map(function (k) { return { n: k.n, marks: k.marks, text: k.text, parts: k.parts, hide: k.hide, topic: set.topic || R.topic(o.subjectId, k.text), on: true }; }) };
        J.items.forEach(function (k) { k.ans = J.ans.filter(function (z) { return z.n === k.n; })[0] || null; same(k); }); review();
      } catch (e) { console.error('pdf questions:', e); w.main.innerHTML = '<div class="rb-none">' + esc(e.message || 'This PDF could not be read.') + '</div>'; w.foot.innerHTML = btn('back', 'fa-arrow-left', 'Back to the files') + (at + 1 < jobs.length ? btn('skip', '', 'Skip this paper', 'go') : ''); }
    }
    function same(k) { k.mark = mark(k.text); k.dup = !!k.mark && !!o.had[k.mark]; if (k.dup) k.on = false; }
    function review() {
      var n = J.items.length, m = J.items.filter(function (k) { return !k.ans; }).length; cutting = null;
      w.main.innerHTML = '<div class="rb-top"><div><h3>' + esc(jobs[at].q.name) + (jobs.length > 1 ? ' (' + (at + 1) + ' of ' + jobs.length + ')' : '') + '</h3><p>' + (J.none ? 'No question numbers were found, so each page is one question. Use Cut to divide them.' : plural(n, 'question') + ' found' + (J.ans.length ? ', ' + (n - m) + ' with an answer' : '. There was no marking scheme') + '. Look them over before you save.') + '</p></div></div><div data-qs>' + J.items.map(card).join('') + '</div><datalist id="biTL">' + topics().map(function (t) { return '<option value="' + esc(t) + '"></option>'; }).join('') + '</datalist>';
      foot(); watch();
    }
    function foot() { var n = J.items.filter(function (k) { return k.on; }).length; w.foot.innerHTML = '<span class="rb-err" role="alert"></span>' + btn('back', 'fa-arrow-left', 'Back to the files') + btn('save', 'fa-check', 'Save ' + plural(n, 'question'), 'go', n ? '' : ' disabled'); }
    function card(k, i) {
      return '<article class="bi-q' + (k.on ? '' : ' out') + '" data-k="' + i + '"><header><b>' + (i + 1) + '</b><label><input type="checkbox" data-e="on"' + (k.on ? ' checked' : '') + '> Keep</label><label>Marks <input type="number" min="0" max="100" data-e="marks" value="' + (k.marks || '') + '"></label><label style="flex:1 1 190px">Topic <input data-e="topic" maxlength="80" list="biTL" style="flex:1;min-width:0" value="' + esc(k.topic) + '"></label>' + (k.dup ? '<span class="rb-tag amber">Already in the bank</span>' : '') + '<span class="sp"></span>' + btn('cut', 'fa-scissors', 'Cut', 'sm', ' title="Divide this into two questions"') + (i ? btn('join', 'fa-link', 'Join to the one above', 'sm') : '') + '</header>' +
        '<div class="bi-two"><div data-pq><div class="bi-wait"></div></div><div><h4>Answer <select data-e="ans" aria-label="Answer for question ' + (i + 1) + '"><option value="">None</option>' + J.ans.map(function (a, z) { return '<option value="' + z + '"' + (k.ans === a ? ' selected' : '') + '>Number ' + a.n + ' in the scheme</option>'; }).join('') + '</select></h4><div data-pa>' + (k.ans ? '<div class="bi-wait"></div>' : '<p class="rb-soft">No answer yet. You can still save it.</p>') + '</div></div></div></article>';
    }
    /* Pictures are cut only when they come near the screen, one after another. */
    var queue = Promise.resolve();
    function watch() { if (eye) eye.disconnect(); eye = new IntersectionObserver(function (E) { E.forEach(function (e) { if (e.isIntersecting) { eye.unobserve(e.target); paint(e.target); } }); }, { root: w.main, rootMargin: '900px' }); w.main.querySelectorAll('.bi-q').forEach(function (c) { eye.observe(c); }); }
    function pics(k) { return queue = queue.then(async function () { if (dead) return; if (!k.pics) k.pics = await cut(J.q, k); if (k.ans && !k.ans.pics) k.ans.pics = await cut(J.ad, k.ans); }).catch(function (e) { console.error('cut:', e); k.pics = k.pics || []; }); }
    function paint(c) { var k = J.items[Number(c.dataset.k)]; pics(k).then(function () { if (!c.isConnected) return; c.querySelector('[data-pq]').innerHTML = shown(k.pics) || '<p class="rb-soft">This cut is empty.</p>'; if (k.ans) c.querySelector('[data-pa]').innerHTML = shown(k.ans.pics || []) || '<p class="rb-soft">This cut is empty.</p>'; }); }
    function shown(P) { return P.map(function (p, i) { return '<div class="bi-pic"><img src="' + p.url + '" width="' + Math.round(p.w * 1.25) + '" alt="" data-p="' + i + '"></div>'; }).join(''); }
    function redo() { var y = w.main.scrollTop; review(); w.main.scrollTop = y; }
    function apart(k, i, pic, f) {
      var p = k.pics[pic], y = p.y0 + p.h * f, part = p.part, P = k.parts, one = P.slice(0, part).concat({ page: P[part].page, y0: P[part].y0, y1: y }), two = [{ page: P[part].page, y0: y, y1: P[part].y1 }].concat(P.slice(part + 1));
      var b = { n: 0, parts: two, hide: k.hide, on: true, ans: null }; k.parts = one; k.pics = null; [k, b].forEach(function (z) { z.text = R.textIn(J.q.pages, z.parts); z.marks = R.marksOf(z.text); z.topic = set.topic || R.topic(o.subjectId, z.text) || k.topic; same(z); });
      var num = b.text.match(/^\W*(?:question\s*)?(\d{1,3})\b/i); if (num) { b.n = +num[1]; b.ans = J.ans.filter(function (a) { return a.n === b.n; })[0] || null; } J.items.splice(i + 1, 0, b); redo();
    }

    w.ov.addEventListener('input', function (e) {
      var t = e.target; if (t.dataset.set) { set[t.dataset.set] = t.type === 'checkbox' ? t.checked : t.value; if (t.dataset.set === 'own') step1(); } if (t.dataset.pair) jobs[Number(t.dataset.pair)].a = t.value === '' ? null : files[Number(t.value)];
      var c = t.closest('.bi-q'), k = c && J.items[Number(c.dataset.k)]; if (!k || !t.dataset.e) return; if (t.dataset.e === 'on') { k.on = t.checked; c.classList.toggle('out', !k.on); foot(); } if (t.dataset.e === 'marks') k.marks = Math.max(0, Math.min(100, Math.round(Number(t.value) || 0))); if (t.dataset.e === 'topic') k.topic = t.value.trim();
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
      if (a === 'save') return save();
    });

    /* ---------- step 3: save ---------- */
    async function save() {
      var keep = J.items.filter(function (k) { return k.on; }), db = firebase.firestore(), now = firebase.firestore.FieldValue.serverTimestamp(), ref = db.collection('resourceBank').doc(), base = 'resource-files/' + o.subjectId + '/rb_' + ref.id + '/', put = [], n = 0; if (eye) eye.disconnect(); working('Saving'); w.busy = true;
      async function up(path, blob) { var r = firebase.storage().ref(base + path); await r.put(blob, { contentType: blob.type || 'application/pdf', cacheControl: 'private, max-age=31536000' }); put.push(base + path); return { url: await r.getDownloadURL(), path: base + path }; }
      async function all(P, name) { return Promise.all(P.map(async function (p, i) { var u = await up(name + '_' + i + (p.blob.type === 'image/png' ? '.png' : '.jpg'), p.blob); return { url: u.url, path: u.path, w: p.w, h: p.h }; })); }
      try {
        var rows = [], own = set.own === '1', src = own ? '' : set.source.trim();
        for (var i = 0; i < keep.length; i++) {
          var k = keep[i]; say('Saving question ' + (i + 1) + ' of ' + keep.length, i / keep.length); await pics(k); if (!k.pics.length) continue;
          var both = await Promise.all([all(k.pics, 'q' + i), k.ans ? all(k.ans.pics || [], 'a' + i) : []]); n++;
          rows.push({ importId: ref.id, subjectId: o.subjectId, subjectName: o.subjectName, board: set.board, year: Number(set.year), topic: k.topic || 'Other questions', text: k.text.slice(0, 12000), marks: k.marks || 0, order: i + 1, room: Math.max(0, Math.min(150, (k.pics[k.pics.length - 1].rest || 0) - 14)), pics: both[0], apics: both[1], atext: k.ans ? k.ans.text.slice(0, 6000) : '', own: own, source: src, mark: k.mark || '', tutors: false, createdBy: o.uid, createdAt: now });
        }
        if (!rows.length) throw new Error('There was nothing to save.'); say('Finishing', 0.98); var files1 = [await up('questions.pdf', jobs[at].q)]; if (jobs[at].a) files1.push(await up('marking_scheme.pdf', jobs[at].a));
        for (var b = 0; b < rows.length; b += 200) { var B = db.batch(); rows.slice(b, b + 200).forEach(function (r) { B.set(db.collection('bankQuestions').doc(), r); }); await B.commit(); }
        await ref.set({ kind: 'import', subjectId: o.subjectId, subjectName: o.subjectName, board: set.board, year: Number(set.year), title: jobs[at].q.name.replace(/\.pdf$/i, '').slice(0, 120), own: own, source: src, count: rows.length, marks: rows.reduce(function (a, r) { return a + r.marks; }, 0), topics: rows.map(function (r) { return r.topic; }).filter(function (t, i, L) { return L.indexOf(t) === i; }).slice(0, 60), files: files1.map(function (f) { return f.path; }), order: 70, tutors: false, createdBy: o.uid, createdAt: now, updatedAt: now });
        rows.forEach(function (r) { if (r.mark) o.had[r.mark] = 1; }); saved += rows.length; w.busy = false; global.PaisleyUI && PaisleyUI.toast(plural(rows.length, 'question') + ' saved', 'success'); J.items.forEach(function (k) { (k.pics || []).concat(k.ans && k.ans.pics || []).forEach(function (p) { URL.revokeObjectURL(p.url); }); });
        if (at + 1 < jobs.length) begin(at + 1); else w.close();
      } catch (e) {
        console.error('save questions:', e); w.busy = false; put.forEach(function (p) { firebase.storage().ref(p).delete().catch(function () {}); }); firebase.firestore().collection('bankQuestions').where('importId', '==', ref.id).get().then(function (s) { s.docs.forEach(function (d) { d.ref.delete(); }); }).catch(function () {});
        review(); err(e.code === 'permission-denied' || e.code === 'storage/unauthorized' ? 'You do not have permission to save here.' : 'Not saved: ' + (e.message || 'check your connection and try again.'));
      }
    }
    step1();
  }
  global.BankImport = { open: open, _: { openPdf: openPdf, cut: cut, mark: mark } };
})(window);
