/* =========================================================
   Tech Studio (admin) > Bootcamp
   The bootcamp shown on the public Tech page (/tech). Saved as siteStatus/techBootcamp; the page reads it
   with js/tech/bootcamp.js (fields described there). It leaves the page by itself the day after it ends.
   TechBootcampAdmin.mount(el, { me }) -> { destroy() }
========================================================= */
(function (g) {
  'use strict';
  var V = g.TechBootcamp, MAX_DATES = 6;
  var draft = null;                                     // kept while the admin looks at other sections
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var CSS = '.tbc{display:flex;flex-direction:column;gap:1rem;max-width:820px}' +
    '.tbc-now{display:flex;align-items:center;gap:.9rem;flex-wrap:wrap;padding:1rem 1.1rem;border-radius:14px;background:#1B4B47;color:#fff}.tbc-now i{font-size:1.25rem;color:#E5F2EF}.tbc-now div{flex:1;min-width:200px}.tbc-now b{display:block;font-size:1rem}.tbc-now span{font-size:.88rem;color:#CFE3DF}' +
    '.tbc-two{display:grid;grid-template-columns:1fr 1fr;gap:.9rem}@media(max-width:600px){.tbc-two{grid-template-columns:1fr}}' +
    '.tbc label{display:block;font-weight:700;font-size:.9rem}.tbc label small{display:block;font-weight:500;font-size:.82rem;color:var(--muted,#5A6E6A);margin:.1rem 0 .1rem}' +
    '.tbc input:not([type=checkbox]),.tbc textarea{display:block;width:100%;box-sizing:border-box;margin-top:.35rem;padding:.6rem .75rem;border:1px solid var(--line,rgba(38,51,49,.16));border-radius:10px;background:var(--surface,#fff);color:inherit;font:inherit;font-size:.92rem;font-weight:500}.tbc textarea{min-height:96px;resize:vertical;line-height:1.5}' +
    '.tbc-day{display:grid;grid-template-columns:170px minmax(0,1fr) auto;gap:.6rem;align-items:center;margin-top:.5rem}.tbc .tbc-day input{margin-top:0}@media(max-width:600px){.tbc-day{grid-template-columns:minmax(0,1fr) auto}.tbc-day input[type=date]{grid-column:1/-1}}' +
    '.tbc-sh{display:flex!important;align-items:center;gap:.7rem;cursor:pointer}.tbc-sh input{width:20px;height:20px;accent-color:#245F5A;flex:none}' +
    '.tbc-foot{display:flex;gap:.6rem;flex-wrap:wrap;align-items:center;border-top:1px solid var(--line,rgba(38,51,49,.1));padding-top:1rem}.tbc-msg{flex-basis:100%;font-size:.9rem;font-weight:700;min-height:1.3em}.tbc-msg.bad{color:var(--error,#b8362a)}';

  function blank() { return { on: true, name: '', about: '', start: '', end: '', usd: '', kes: '', button: 'Reserve a place', dates: [{ day: '', what: 'Learning and studio building begins' }, { day: '', what: 'Online graduation, best projects crowned and certificates' }] }; }

  function mount(el, o) {
    if (!document.getElementById('tbc-css')) { var st = document.createElement('style'); st.id = 'tbc-css'; st.textContent = CSS; document.head.appendChild(st); }
    var ref = db.collection('siteStatus').doc('techBootcamp'), saved = null, dead = false;
    el.innerHTML = '<div class="cr-empty">Loading the bootcamp…</div>';
    ref.get().then(function (s) {
      if (dead) return;
      saved = s.exists ? s.data() : null;
      if (!draft) draft = Object.assign(blank(), saved || {}, saved ? { dates: (saved.dates || []).map(function (d) { return { day: d.day, what: d.what }; }) } : {});
      paint();
    }, function (e) { if (!dead) el.innerHTML = '<div class="cr-empty">Could not load the bootcamp: ' + esc(g.TechUI.errMsg(e)) + '</div>'; });

    function nowHtml() {
      var st = V.stateOf(saved), t, d, i;
      if (st === 'on') { i = 'fa-circle-check'; t = saved.name + ' is on the Tech page'; d = V.range(saved) + '. It comes off by itself after ' + V.dayText(saved.end, true) + '.'; }
      else if (st === 'finished') { i = 'fa-clock-rotate-left'; t = saved.name + ' has finished'; d = 'It ended on ' + V.dayText(saved.end, true) + ', so the Tech page no longer shows it. Change the name and dates below for the next one.'; }
      else { i = 'fa-eye-slash'; t = 'No bootcamp is showing'; d = 'The Tech page speaks about Tech Studio in general.'; }
      return '<div class="tbc-now"><i class="fas ' + i + '" aria-hidden="true"></i><div><b>' + esc(t) + '</b><span>' + esc(d) + '</span></div><a class="cr-btn" href="/tech" target="_blank" rel="noopener">Open the page</a></div>';
    }
    function input(k, label, hint, attrs) { return '<label>' + label + (hint ? '<small>' + hint + '</small>' : '') + '<input data-k="' + k + '" value="' + esc(draft[k]) + '" ' + (attrs || '') + '></label>'; }
    function paint() {
      el.innerHTML = '<div class="tbc"><div class="cr-bar" style="margin:0"><div><h3>Bootcamp</h3><div class="cr-sub">What parents see about your bootcamp on the public Tech page.</div></div></div>' + nowHtml() +
        '<label class="tbc-sh"><input type="checkbox" data-k="on"' + (draft.on ? ' checked' : '') + '><span>Show this bootcamp on the Tech page</span></label>' +
        input('name', 'Name', '', 'maxlength="80" placeholder="Easter Creator Bootcamp"') +
        '<div class="tbc-two">' + input('start', 'First day', '', 'type="date"') + input('end', 'Last day', '', 'type="date"') + '</div>' +
        '<div class="tbc-two">' + input('kes', 'Price in KES', '', 'type="number" min="0" max="10000000" step="1" inputmode="numeric" placeholder="6500"') + input('usd', 'Price in USD', '', 'type="number" min="0" max="100000" step="1" inputmode="numeric" placeholder="50"') + '</div>' +
        '<label>About it<small>Leave empty to keep the usual words.</small><textarea data-k="about" maxlength="500">' + esc(draft.about) + '</textarea></label>' +
        '<div><label>Key dates<small>Shown as a short list. Rows without a date are left out.</small></label>' + draft.dates.map(function (d, i) {
          return '<div class="tbc-day"><input type="date" data-d="' + i + '" data-f="day" value="' + esc(d.day) + '" aria-label="Date ' + (i + 1) + '"><input data-d="' + i + '" data-f="what" value="' + esc(d.what) + '" maxlength="100" placeholder="What happens that day" aria-label="What happens on date ' + (i + 1) + '"><button type="button" class="cr-btn" data-act="del" data-i="' + i + '" aria-label="Remove date ' + (i + 1) + '"><i class="fas fa-trash" aria-hidden="true"></i></button></div>';
        }).join('') + (draft.dates.length < MAX_DATES ? '<button type="button" class="cr-btn" data-act="add" style="margin-top:.6rem"><i class="fas fa-plus" aria-hidden="true"></i> Add a date</button>' : '') + '</div>' +
        input('button', 'Words on the button', '', 'maxlength="30"') +
        '<div class="tbc-foot"><button type="button" class="cr-btn primary" data-act="save"><i class="fas fa-floppy-disk" aria-hidden="true"></i> Save</button><button type="button" class="cr-btn" data-act="preview"><i class="fas fa-eye" aria-hidden="true"></i> Preview</button><div class="tbc-msg" role="status"></div></div></div>';
    }
    function say(t, bad) { var m = el.querySelector('.tbc-msg'); if (m) { m.textContent = t; m.classList.toggle('bad', !!bad); } }
    function clean() {
      var t = function (s) { return String(s || '').trim(); }, n = function (x) { return Math.max(0, Math.round(Number(x) || 0)); };
      return { on: !!draft.on, name: t(draft.name), about: t(draft.about), start: draft.start, end: draft.end, kes: n(draft.kes), usd: n(draft.usd), button: t(draft.button) || 'Reserve a place',
        dates: draft.dates.filter(function (d) { return d.day && t(d.what); }).map(function (d) { return { day: d.day, what: t(d.what) }; }) };
    }
    function problem(b) {
      if (!b.name) return ['name', 'Give the bootcamp a name.'];
      if (!b.start) return ['start', 'Choose the first day.'];
      if (!b.end) return ['end', 'Choose the last day.'];
      if (b.end < b.start) return ['end', 'The last day is before the first day.'];
      return null;
    }
    function onInput(e) {
      var t = e.target;
      if (t.dataset.k) draft[t.dataset.k] = t.type === 'checkbox' ? t.checked : t.value;
      else if (t.dataset.d) draft.dates[+t.dataset.d][t.dataset.f] = t.value;
      say('');
    }
    function onClick(e) {
      var b = e.target.closest('[data-act]'); if (!b) return;
      var a = b.dataset.act;
      if (a === 'add') { draft.dates.push({ day: '', what: '' }); paint(); return; }
      if (a === 'del') { draft.dates.splice(+b.dataset.i, 1); paint(); return; }
      var doc = clean(), bad = doc.on || a === 'preview' ? problem(doc) : null;
      if (bad) { say(bad[1], true); el.querySelector('[data-k="' + bad[0] + '"]').focus(); return; }
      if (a === 'preview') {
        try { localStorage.setItem(V.PREVIEW, JSON.stringify(Object.assign({}, doc, { on: true }))); } catch (x) { }
        if (V.stateOf(Object.assign({}, doc, { on: true })) === 'finished') { say('These dates have passed, so the page would not show it. Choose new dates first.', true); return; }
        g.open('/tech?preview=1', '_blank'); return;
      }
      b.disabled = true;
      ref.set(Object.assign({}, doc, { updatedAt: firebase.firestore.FieldValue.serverTimestamp(), updatedBy: o.me.uid })).then(function () {
        saved = doc; draft = Object.assign({}, doc, { kes: doc.kes || '', usd: doc.usd || '', dates: doc.dates.map(function (d) { return Object.assign({}, d); }) }); if (dead) return;
        paint();
        var st = V.stateOf(doc); say(st === 'on' ? 'Saved. It is on the Tech page now.' : st === 'finished' ? 'Saved, but the last day has passed, so the page does not show it.' : 'Saved. The Tech page shows no bootcamp.');
      }, function (er) { b.disabled = false; say('Could not save: ' + g.TechUI.errMsg(er), true); });
    }
    el.addEventListener('input', onInput); el.addEventListener('click', onClick);
    return { destroy: function () { dead = true; el.removeEventListener('input', onInput); el.removeEventListener('click', onClick); } };
  }
  g.TechBootcampAdmin = { mount: mount };
})(window);
