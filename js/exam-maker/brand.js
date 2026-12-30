/* =========================================================
   Paisley Exam Maker: a school's name, logo and colours, on the page
   -----------------------------------------------------------
   Used by /exam-maker (the public page) and /exam-maker/studio. Needs bank-paper.js, whose palette() is the
   same one the PDF uses, so what is shown here is what prints.
     ExamBrand.sheet(brand, { title, sub, scheme, cells, body })   the top of a paper, as HTML
     ExamBrand.vars(brand)                                         its colours as CSS variables
     ExamBrand.readLogo(file)  -> { logo, colours: [hex] }         made small, and its own colours picked out
     ExamBrand.call(name, data)                                    the server (functions/exam-maker.js)
========================================================= */
var ExamBrand = (function () {
  'use strict';
  var API = 'https://us-central1-paisley-89c77.cloudfunctions.net/';
  var SETS = [['Pine', '#245F5A', '#F5C842'], ['Navy', '#1D3A6E', '#F2A93B'], ['Maroon', '#7A1E2E', '#E9C46A'], ['Forest', '#2D5A27', '#F4B942'], ['Violet', '#4B3480', '#6FD1C4'], ['Slate', '#36454F', '#FF8A5B'], ['Royal', '#1F4FBF', '#FFD23F'], ['Cocoa', '#5C3B28', '#8CC7A1']];
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function rgb(c) { return 'rgb(' + c.join(',') + ')'; }
  function vars(b) { var p = BankPaper.palette({ main: b.main || SETS[0][1], accent: b.accent || SETS[0][2] }); return ['deep', 'teal', 'sage', 'paper', 'line', 'pale', 'gold'].map(function (k) { return '--x-' + k + ':' + rgb(p[k]); }).join(';'); }
  function logoOk(l) { return /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(l || '') ? l : /^\/img\/[\w./-]+$/.test(l || '') ? l : ''; }
  function sheet(b, o) {
    o = o || {}; var logo = logoOk(b.logo);
    return '<div class="xs" style="' + vars(b) + '"><div class="xs-h">' + (logo ? '<span class="xs-logo"><img src="' + logo + '" alt=""></span>' : '') + '<div class="xs-t"><b class="xs-n">' + esc(b.name || 'Your school name') + '</b><strong>' + (o.scheme ? 'MARKING SCHEME' : 'EXAM') + '</strong><span class="xs-e">' + esc(o.title || 'Name of the exam') + '</span>' +
      (o.sub ? '<small>' + esc(o.sub) + '</small>' : '') + (b.line ? '<small>' + esc(b.line) + '</small>' : '') + '</div>' + (o.scheme ? '<em>FOR TEACHERS ONLY</em>' : '') + '</div>' +
      (o.cells ? '<div class="xs-c">' + o.cells.map(function (c) { return '<span><i>' + esc(c[0]) + '</i><b>' + esc(c[1]) + '</b></span>'; }).join('') + '</div>' : '') + '<div class="xs-b">' + (o.body || '') + '</div>' + (o.foot === false ? '' : '<div class="xs-f"><span>' + esc([b.name, b.contact].filter(Boolean).join('  |  ')) + '</span><b>Page 1</b></div>') + '</div>';
  }
  var css = '.xs{background:#fff;color:#263331;overflow:hidden;display:flex;flex-direction:column;font-size:12px;line-height:1.5}.xs-h{position:relative;display:flex;align-items:center;gap:1.2em;background:var(--x-deep);color:#fff;padding:1.3em 1.6em;border-bottom:.45em solid var(--x-teal);box-shadow:0 .17em 0 var(--x-gold);overflow:hidden;min-height:9.4em;transition:background-color .5s,border-color .5s}.xs-h::after{content:"";position:absolute;right:-3.6em;top:-7em;width:15em;height:15em;border-radius:50%;background:var(--x-teal);opacity:.17;transition:background-color .5s}' +
    '.xs-logo{flex:none;width:8.6em;height:6.6em;background:#fff;display:grid;place-items:center;padding:.5em;z-index:1}.xs-logo img{max-width:100%;max-height:5.6em;object-fit:contain;display:block}.xs-t{min-width:0;flex:1;display:flex;flex-direction:column;z-index:1}.xs-t>*{overflow-wrap:anywhere}.xs-n{font-size:1.12em}.xs-t strong{font-size:1.95em;line-height:1.15;font-weight:800;color:#fff}.xs-e{font-weight:700;font-size:1.12em;color:var(--x-sage)}.xs-t small{font-size:.86em;color:var(--x-sage)}.xs-h em{position:absolute;right:1.4em;bottom:1em;background:var(--x-gold);color:#263331;font:700 .72em/1 inherit;font-style:normal;padding:.45em .8em;z-index:2}' +
    '.xs-c{display:flex;margin:1.6em 1.6em 0;background:var(--x-paper);border:1px solid var(--x-line)}.xs-c span{flex:1;min-width:0;padding:.45em .9em;border-left:1px solid var(--x-line)}.xs-c span:first-child{border:0}.xs-c i{display:block;font-style:normal;font-size:.68em;font-weight:700;text-transform:uppercase;color:#5A6E6A}.xs-c b{color:var(--x-deep);transition:color .5s}.xs-b{padding:1.1em 1.6em;flex:1}.xs-f{display:flex;justify-content:space-between;gap:1em;margin:0 1.6em;padding:.7em 0 .9em;border-top:1px solid var(--x-line);font-size:.78em;color:#5A6E6A}.xs-f b{white-space:nowrap}' +
    '.xs-q{display:grid;grid-template-columns:2em 1fr;gap:.2em .9em;margin-top:1em}.xs-q>b:first-child{background:var(--x-deep);color:#fff;height:1.75em;display:grid;place-items:center;transition:background-color .5s}.xs-q p{margin:0}.xs-m{grid-column:2;text-align:right;color:var(--x-deep);font-weight:800}.xs-m::before{content:"";display:inline-block;width:11em;border-bottom:1px dotted #5A6E6A;margin-right:.6em}';
  function style() { if (document.getElementById('xs-css')) return; var s = document.createElement('style'); s.id = 'xs-css'; s.textContent = css + BankPaper.css; document.head.appendChild(s); }

  function hex(r, g, b) { return '#' + [r, g, b].map(function (v) { return Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0'); }).join('').toUpperCase(); }
  /* The two strongest colours that are far enough apart. White, grey and black do not count. */
  function coloursOf(d) {
    var n = {}, i; for (i = 0; i < d.length; i += 16) { if (d[i + 3] < 200) continue; var r = d[i], g = d[i + 1], b = d[i + 2], hi = Math.max(r, g, b), lo = Math.min(r, g, b); if (hi - lo < 40 || hi < 40) continue; var k = (r >> 5) + '.' + (g >> 5) + '.' + (b >> 5), v = n[k] = n[k] || [0, 0, 0, 0]; v[0] += r; v[1] += g; v[2] += b; v[3]++; }
    var L = Object.keys(n).map(function (k) { var v = n[k]; return { c: [v[0] / v[3], v[1] / v[3], v[2] / v[3]], n: v[3] }; }).sort(function (a, b) { return b.n - a.n; }), out = [];
    L.forEach(function (k) { if (out.length < 4 && k.n > (L[0].n * 0.03) && out.every(function (o) { return Math.hypot(o[0] - k.c[0], o[1] - k.c[1], o[2] - k.c[2]) > 90; })) out.push(k.c); }); return out.map(function (c) { return hex(c[0], c[1], c[2]); });
  }
  function readLogo(file) {
    return new Promise(function (ok, no) {
      if (!file || !/^image\/(png|jpeg|webp|svg\+xml|gif)$/.test(file.type)) return no(new Error('Choose a picture: PNG, JPG, WebP or SVG.')); if (file.size > 12 * 1024 * 1024) return no(new Error('That picture is over 12 MB. Choose a smaller one.'));
      var u = URL.createObjectURL(file), im = new Image(); im.onerror = function () { URL.revokeObjectURL(u); no(new Error('That picture could not be read. Try a PNG or JPG.')); };
      im.onload = function () {
        try {
          var W = im.naturalWidth || 600, H = im.naturalHeight || 600, c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true }), out = '', size = 520;
          function at(max) { var k = Math.min(1, max / Math.max(W, H)); if (/svg/.test(file.type)) k = max / Math.max(W, H); c.width = Math.max(1, Math.round(W * k)); c.height = Math.max(1, Math.round(H * k)); g.clearRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height); }
          at(size); var colours = coloursOf(g.getImageData(0, 0, c.width, c.height).data); out = c.toDataURL('image/png'); while (out.length > 260000 && size > 120) { size *= 0.8; at(size); out = c.toDataURL('image/png'); } URL.revokeObjectURL(u); ok({ logo: out, colours: colours });
        } catch (e) { no(new Error('That picture could not be read. Try a PNG or JPG.')); }
      }; im.src = u;
    });
  }
  function call(name, data) {
    return fetch(API + name, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ data: data || {} }) }).catch(function () { throw new Error('No connection. Check your internet and try again.'); }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (j.error || !r.ok) { var e = new Error((j.error && j.error.message) || 'Something went wrong. Please try again.'); e.status = j.error && j.error.status; throw e; } return j.result; }); });
  }
  return { SETS: SETS, sheet: sheet, vars: vars, style: style, readLogo: readLogo, call: call, esc: esc };
})();
