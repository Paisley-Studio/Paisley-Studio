/* Studio Desk dashboard charts: Enrolment growth, Enrolments by Key Stage,
   Learning model split. Drawn in plain HTML/SVG (no Chart.js) from the real
   student accounts (`students`), not the public enrolment form.

   - Tech Studio builders are a separate system and are left out.
   - Online students (no studentType) are instructor-led (live classes);
     remote students are self-paced. CBC tuition students have no Key Stage
     or model, so they get their own row / footnote.

   AdminDashCharts.render({ students, enrolments }) — safe to call often. */
var AdminDashCharts = (function () {
  'use strict';

  var KS = [
    { id: 'Key Stage 2 (Years 3-6)', short: 'KS2', name: 'Key Stage 2', years: 'Years 3–6' },
    { id: 'Key Stage 3 (Years 7-9)', short: 'KS3', name: 'Key Stage 3', years: 'Years 7–9' },
    { id: 'Key Stage 4 (Years 10-11) — IGCSE', short: 'KS4', name: 'Key Stage 4', years: 'Years 10–11 · IGCSE' },
    { id: 'Key Stage 5 (Years 12-13) — A-Level', short: 'KS5', name: 'Key Stage 5', years: 'Years 12–13 · A-Level' }
  ];
  var C = { led: '#2A9D8F', self: '#C08A0E', deep: '#245F5A', brand: '#55BFB3' };
  var range = 6;           // growth chart: months shown (6 or 12)
  var last = null;         // last data, for re-render on toggle

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function el(id) { return document.getElementById(id); }
  function fmt(n) { return Number(n || 0).toLocaleString('en-GB'); }
  function pct(a, b) { return b ? Math.round((a / b) * 100) : 0; }
  function ksOf(s) {
    var v = String(s.keyStage || s['Key Stage'] || '');
    for (var i = 0; i < KS.length; i++) if (v === KS[i].id || v.indexOf(KS[i].name) === 0) return KS[i].id;
    return '';
  }
  function base(students) {
    return (students || []).filter(function (s) { return s && s.studentType !== 'tech'; });
  }
  function dateOf(s) {
    var d = s.date || s.createdAt;
    if (d && typeof d.toDate === 'function') d = d.toDate();
    d = d ? new Date(d) : new Date();
    return isNaN(d) ? new Date() : d;
  }
  function empty(icon, title, text) {
    return '<div class="dc-empty"><span class="dc-empty-ic"><i class="fas ' + icon + '" aria-hidden="true"></i></span>' +
      '<b>' + esc(title) + '</b><span>' + esc(text) + '</span></div>';
  }
  function chip(delta) {
    if (delta === null) return '';
    var up = delta >= 0;
    return '<span class="dc-chip ' + (up ? 'up' : 'down') + '"><i class="fas fa-arrow-' + (up ? 'up' : 'down') + '" aria-hidden="true"></i>' +
      (up ? '+' : '') + delta + '%</span>';
  }

  /* ---------- Enrolment growth ---------- */
  function growth(list) {
    var host = el('dcGrowth'); if (!host) return;
    var now = new Date(), months = [];
    for (var i = range * 2 - 1; i >= 0; i--) {
      var d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push({ y: d.getFullYear(), m: d.getMonth(), n: 0,
        short: d.toLocaleDateString('en-GB', { month: 'short' }),
        long: d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }) });
    }
    list.forEach(function (s) {
      var d = dateOf(s);
      for (var j = 0; j < months.length; j++) if (months[j].y === d.getFullYear() && months[j].m === d.getMonth()) { months[j].n++; break; }
    });
    var prev = months.slice(0, range), cur = months.slice(range);
    var total = cur.reduce(function (a, b) { return a + b.n; }, 0);
    var before = prev.reduce(function (a, b) { return a + b.n; }, 0);
    var delta = before ? Math.round(((total - before) / before) * 100) : null;

    el('dcGrowthTotal').innerHTML = '<span class="dc-hero">' + fmt(total) + '</span>' +
      '<span class="dc-hero-lbl">in the last ' + range + ' months</span>' + chip(delta);

    if (!list.length) { host.innerHTML = empty('fa-chart-column', 'No students yet', 'Bars appear here as students register.'); return; }

    var max = Math.max.apply(null, cur.map(function (m) { return m.n; })) || 1;
    var nice = max <= 4 ? 4 : Math.ceil(max / 4) * 4;
    var ticks = [nice, nice * 0.75, nice * 0.5, nice * 0.25, 0].map(function (t) { return Math.round(t * 10) / 10; });
    var peak = cur.reduce(function (a, b, i) { return b.n > cur[a].n ? i : a; }, cur.length - 1);
    if (!cur[peak].n) peak = cur.length - 1;

    host.innerHTML =
      '<div class="dc-plot">' +
        '<div class="dc-yaxis">' + ticks.map(function (t) { return '<span>' + t + '</span>'; }).join('') + '</div>' +
        '<div class="dc-area">' +
          '<div class="dc-grid">' + ticks.map(function () { return '<i></i>'; }).join('') + '</div>' +
          '<div class="dc-bars" style="--n:' + cur.length + '">' + cur.map(function (m, i) {
            var h = Math.max((m.n / nice) * 100, 3);
            var hot = i === peak;
            var was = i ? cur[i - 1].n : prev[range - 1].n, d = m.n - was;
            return '<div class="dc-col' + (hot ? ' hot' : '') + (i >= cur.length / 2 ? ' end' : '') + '" tabindex="0" aria-label="' + esc(m.long) + ': ' + m.n + ' new student' + (m.n === 1 ? '' : 's') + '">' +
              '<div class="dc-track">' +
                '<div class="dc-bar" style="height:' + h + '%"><i></i></div>' +
                '<div class="dc-tip" style="bottom:max(0px,calc(' + h + '% - 34px))"><span>' + esc(m.long) + '</span><div>New students<b>' + m.n + '</b></div><div>Than the month before<b>' + (d > 0 ? '+' : '') + d + '</b></div></div>' +
              '</div>' +
              '<span class="dc-x">' + esc(m.short) + '</span>' +
            '</div>';
          }).join('') + '</div>' +
        '</div>' +
      '</div>';
  }

  /* ---------- Enrolments by Key Stage ---------- */
  function keyStages(list) {
    var host = el('dcKs'); if (!host) return;
    var rows = KS.map(function (k) { return { label: k.name, sub: k.years, tag: k.short, n: 0, id: k.id }; });
    var cbc = 0, unset = 0;
    list.forEach(function (s) {
      if (s.studentType === 'tuition') { cbc++; return; }
      var id = ksOf(s), r = null;
      for (var i = 0; i < rows.length; i++) if (rows[i].id === id) r = rows[i];
      if (r) r.n++; else unset++;
    });
    if (cbc) rows.push({ label: 'CBC tuition', sub: 'Kenyan curriculum', tag: 'CBC', n: cbc });
    if (unset) rows.push({ label: 'Not set', sub: 'No Key Stage on file', tag: '—', n: unset, muted: true });
    var total = rows.reduce(function (a, b) { return a + b.n; }, 0);
    el('dcKsTotal').textContent = fmt(total) + ' student' + (total === 1 ? '' : 's');
    if (!total) { host.innerHTML = empty('fa-layer-group', 'No students yet', 'Each Key Stage fills in as students join.'); return; }
    var max = Math.max.apply(null, rows.map(function (r) { return r.n; })) || 1;
    var top = rows.reduce(function (a, b) { return b.n > a.n ? b : a; }, rows[0]);
    host.innerHTML = '<div class="dc-ks">' + rows.map(function (r) {
      return '<div class="dc-ks-row' + (r.muted ? ' muted' : '') + '" tabindex="0" title="' + esc(r.label) + ': ' + r.n + ' (' + pct(r.n, total) + '%)">' +
        '<span class="dc-ks-tag' + (r === top && r.n ? ' hot' : '') + '">' + esc(r.tag) + '</span>' +
        '<div class="dc-ks-main">' +
          '<div class="dc-ks-top"><span class="dc-ks-name">' + esc(r.label) + ' <small>' + esc(r.sub) + '</small></span>' +
          '<span class="dc-ks-val"><b>' + fmt(r.n) + '</b> · ' + pct(r.n, total) + '%</span></div>' +
          '<div class="dc-ks-track"><div class="dc-ks-fill' + (r === top && r.n ? ' hot' : '') + '" style="width:' + (r.n ? Math.max((r.n / max) * 100, 2) : 0) + '%"></div></div>' +
        '</div>' +
      '</div>';
    }).join('') + '</div>';
  }

  /* ---------- Learning model split ---------- */
  function model(list) {
    var host = el('dcModel'); if (!host) return;
    var led = 0, self = 0, cbc = 0;
    list.forEach(function (s) {
      if (s.studentType === 'tuition') cbc++;
      else if (s.studentType === 'remote' || s.studentType === 'selfled') self++;
      else led++;
    });
    var total = led + self;
    if (!total) { host.innerHTML = ''; return; }
    var lp = pct(led, total), sp = 100 - lp;
    var lead = led >= self ? { n: lp, w: 'instructor-led' } : { n: sp, w: 'self-paced' };
    var seg = function (n, p, color, label) {
      return n ? '<div class="dc-seg" style="flex:' + n + ';background:' + color + '" title="' + label + ': ' + n + ' (' + p + '%)"></div>' : '';
    };
    var card = function (icon, color, label, detail, n, p) {
      return '<div class="dc-mcard"><span class="dc-mdot" style="background:' + color + '"></span>' +
        '<div><div class="dc-mname"><i class="fas ' + icon + '" aria-hidden="true"></i> ' + label + '</div>' +
        '<div class="dc-mdet">' + detail + '</div></div>' +
        '<div class="dc-mnum"><b>' + fmt(n) + '</b><span>' + p + '%</span></div></div>';
    };
    host.innerHTML =
      '<div class="dc-model-hero"><b>How they learn</b><span class="dc-hero-lbl">' + lead.n + '% ' + lead.w + '</span></div>' +
      '<div class="dc-split" role="img" aria-label="Instructor-led ' + led + ' (' + lp + '%), self-paced ' + self + ' (' + sp + '%)">' +
        seg(led, lp, C.led, 'Instructor-led') + seg(self, sp, C.self, 'Self-paced') + '</div>' +
      '<div class="dc-mcards">' +
        card('fa-chalkboard-user', C.led, 'Instructor-led', 'Online · live classes', led, lp) +
        card('fa-laptop-house', C.self, 'Self-paced', 'Remote and self-led · own schedule', self, sp) +
      '</div>' +
      (cbc ? '<div class="dc-foot"><i class="fas fa-circle-info" aria-hidden="true"></i> ' + cbc + ' CBC tuition student' + (cbc === 1 ? ' is' : 's are') + ' counted separately.</div>' : '');
  }

  function render(data) {
    last = data || last || {};
    var list = base(last.students);
    growth(list); keyStages(list); model(list);
  }

  function setRange(n) {
    range = n;
    document.querySelectorAll('#dcRange button').forEach(function (b) {
      var on = Number(b.getAttribute('data-range')) === n;
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    render();
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('#dcRange button');
    if (b) setRange(Number(b.getAttribute('data-range')));
  });

  (function css() {
    if (document.getElementById('dc-css')) return;
    var s = document.createElement('style'); s.id = 'dc-css';
    s.textContent = [
      '.dc-card{position:relative;overflow-x:clip;}',
      '.dc-card .panel-head{align-items:flex-start;}',
      '.dc-ic{width:38px;height:38px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;background:var(--paper,#f4f6f5);border:1px solid var(--line-soft);color:var(--brand-deep,#245F5A);font-size:.9rem;flex-shrink:0;}',
      '.dc-title{display:flex;gap:.75rem;align-items:center;}',
      '.dc-pill{display:inline-flex;background:var(--paper,#f4f6f5);border:1px solid var(--line-soft);border-radius:9px;padding:3px;gap:2px;}',
      '.dc-pill button{border:0;background:transparent;font:inherit;font-size:.74rem;font-weight:700;color:var(--muted);padding:.38rem .9rem;border-radius:7px;cursor:pointer;transition:all .2s;}',
      '.dc-pill button.on{background:var(--fill,#245F5A);color:#fff;}',
      '.dc-count{font-size:.74rem;font-weight:700;color:var(--muted);background:var(--paper,#f4f6f5);border:1px solid var(--line-soft);border-radius:999px;padding:.35rem .8rem;white-space:nowrap;}',
      '.dc-summary{display:flex;align-items:baseline;gap:.6rem;flex-wrap:wrap;margin:.25rem 0 0;}',
      '.dc-hero{font-size:1.6rem;font-weight:700;color:var(--ink);line-height:1;letter-spacing:-.5px;}',
      '.dc-hero-lbl{font-size:.8rem;color:var(--muted);font-weight:600;}',
      '.dc-chip{display:inline-flex;align-items:center;gap:.3rem;font-size:.72rem;font-weight:800;padding:.22rem .6rem;border-radius:999px;}',
      '.dc-chip i{font-size:.62rem;}',
      '.dc-chip.up{background:var(--good-bg);color:var(--good);}',
      '.dc-chip.down{background:rgba(192,57,43,.1);color:#a5342a;}',
      /* growth plot */
      '.dc-plot{display:flex;gap:.6rem;height:236px;padding-top:8px;}',
      '.dc-yaxis{display:flex;flex-direction:column;justify-content:space-between;padding-bottom:26px;font-size:.68rem;color:var(--muted);font-weight:600;text-align:right;min-width:22px;}',
      '.dc-yaxis span{line-height:0;}',
      '.dc-area{position:relative;flex:1;}',
      '.dc-grid{position:absolute;inset:0 0 26px 0;display:flex;flex-direction:column;justify-content:space-between;pointer-events:none;}',
      '.dc-grid i{display:block;border-top:1px solid var(--line-soft);}',
      '.dc-grid i:last-child{border-top:1px solid var(--line-soft);}',
      '.dc-bars{position:absolute;inset:0;display:grid;grid-template-columns:repeat(var(--n),1fr);gap:clamp(3px,.7vw,9px);padding:0 4px;}',
      '.dc-col{position:relative;display:flex;flex-direction:column;align-items:center;outline:none;cursor:default;}',
      '.dc-track{position:relative;flex:1;width:100%;max-width:78px;display:flex;align-items:flex-end;justify-content:center;}',
      '.dc-bar{position:relative;width:100%;border-radius:9px 9px 0 0;min-height:8px;transition:height .7s cubic-bezier(.16,1,.3,1);background:var(--bar,#B9DCD5)}',
      '.dc-bar::before{content:"";position:absolute;inset:0;border-radius:inherit;background:var(--fill,#245F5A);opacity:0;transition:opacity .2s}',
      '.dc-bar i{position:absolute;left:50%;top:0;bottom:12%;width:1px;background:rgba(255,255,255,.35);opacity:0}.dc-bar i::before{content:"";position:absolute;left:50%;top:0;width:13px;height:13px;border-radius:50%;background:#245F5A;border:2px solid var(--dk-white,#fff);box-shadow:0 2px 6px rgba(8,16,14,.4);transform:translate(-50%,-50%)}',
      '.dc-bars:not(:hover):not(:focus-within) .dc-col.hot .dc-bar::before,.dc-bars:not(:hover):not(:focus-within) .dc-col.hot .dc-bar i,.dc-bars:not(:hover):not(:focus-within) .dc-col.hot .dc-tip,.dc-col:hover .dc-bar::before,.dc-col:hover .dc-bar i,.dc-col:hover .dc-tip,.dc-col:focus .dc-bar::before,.dc-col:focus .dc-bar i,.dc-col:focus .dc-tip{opacity:1}',
      '.dc-x{height:26px;display:flex;align-items:center;font-size:.7rem;font-weight:700;color:var(--muted);}',
      '.dc-tip{position:absolute;left:calc(50% + 14px);background:#14211E;color:#fff;font-size:.72rem;font-weight:600;padding:.55rem .7rem;border-radius:9px;white-space:nowrap;opacity:0;pointer-events:none;transition:opacity .15s;z-index:3;box-shadow:0 12px 26px -10px rgba(8,16,14,.7);border:1px solid rgba(255,255,255,.1)}',
      '.dc-tip span{display:block;color:rgba(255,255,255,.66);font-size:.68rem;margin-bottom:.2rem}.dc-tip div{display:flex;justify-content:space-between;gap:1.1rem;line-height:1.6}.dc-tip b{font-weight:700}.dc-col.end .dc-tip{left:auto;right:calc(50% + 14px)}',
      /* key stage rows */
      '.dc-ks{display:flex;flex-direction:column;gap:.15rem;}',
      '.dc-ks-row{display:flex;align-items:center;gap:.7rem;padding:.42rem .3rem;border-radius:9px;transition:background .2s;outline:none;}',
      '.dc-ks-row:hover,.dc-ks-row:focus{background:var(--paper,#f4f6f5);}',
      '.dc-ks-row.muted{opacity:.7;}',
      '.dc-ks-tag{width:34px;height:34px;border-radius:9px;display:flex;align-items:center;justify-content:center;font-size:.72rem;font-weight:800;background:rgba(85,191,179,.14);color:#245F5A;flex-shrink:0;}',
      '.dc-ks-tag.hot{background:#245F5A;color:#fff;}',
      '.dc-ks-main{flex:1;min-width:0;}',
      '.dc-ks-top{display:flex;justify-content:space-between;align-items:baseline;gap:.6rem;margin-bottom:.4rem;}',
      '.dc-ks-name{font-size:.82rem;font-weight:700;color:var(--ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
      '.dc-ks-name small{font-weight:600;color:var(--muted);font-size:.7rem;margin-left:.25rem;}',
      '.dc-ks-val{font-size:.74rem;color:var(--muted);font-weight:600;white-space:nowrap;}',
      '.dc-ks-val b{color:var(--ink);font-size:.86rem;}',
      '.dc-ks-track{height:7px;border-radius:999px;background:var(--paper,#eef2f1);overflow:hidden;}',
      '.dc-ks-fill{height:100%;border-radius:999px;transition:width .6s cubic-bezier(.2,.8,.2,1);background:var(--bar,#B9DCD5);}',
      '.dc-ks-fill.hot{background:var(--fill,#245F5A);}',
      /* model split */
      '.dc-model-hero{display:flex;align-items:baseline;justify-content:space-between;margin:.9rem 0 .5rem;padding-top:.85rem;border-top:1px solid var(--line-soft);font-size:.86rem}.dc-model-hero b{font-weight:700}',
      '.dc-split{display:flex;gap:2px;height:9px;border-radius:999px;overflow:hidden;margin-bottom:.5rem;}',
      '.dc-seg{height:100%;min-width:6px;transition:flex .6s cubic-bezier(.2,.8,.2,1);}',
      '.dc-mcards{display:grid;grid-template-columns:1fr 1fr;gap:.6rem;}',
      '.dc-mcard{display:flex;align-items:center;gap:.5rem;padding:.2rem 0;}.dc-mname i,.dc-mdet{display:none}',
      '.dc-mdot{width:10px;height:10px;border-radius:50%;flex-shrink:0;}',
      '.dc-mname{font-size:.82rem;font-weight:700;color:var(--ink);}',
      '.dc-mname i{color:var(--muted);font-size:.75rem;margin-right:.15rem;}',
      '.dc-mdet{font-size:.7rem;color:var(--muted);margin-top:.1rem;}',
      '.dc-mnum{margin-left:auto;display:flex;align-items:baseline;gap:.35rem;}',
      '.dc-mnum b{display:block;font-size:.9rem;font-weight:700;color:var(--ink);line-height:1;}',
      '.dc-mnum span{font-size:.7rem;color:var(--muted);font-weight:700;}',
      '.dc-foot{margin-top:.8rem;font-size:.72rem;color:var(--muted);display:flex;gap:.4rem;align-items:center;}',
      /* empty */
      '.dc-empty{height:100%;min-height:200px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.3rem;text-align:center;color:var(--muted);font-size:.78rem;}',
      '.dc-empty b{color:var(--ink);font-size:.88rem;}',
      '.dc-empty-ic{width:46px;height:46px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:rgba(85,191,179,.14);color:#245F5A;margin-bottom:.3rem;}',
      '@media(prefers-reduced-motion:reduce){.dc-bar,.dc-ks-fill,.dc-seg{transition:none;}}'
    ].join('');
    document.head.appendChild(s);
  })();

  return { render: render, setRange: setRange };
})();
