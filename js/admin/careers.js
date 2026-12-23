/* Admin > Careers: tutor jobs shown on careers.html. A job document is public while it is open or
   filled, so nothing private is ever put in it: a hidden salary is not saved at all, and who was
   hired is kept on the application (tutors/{id}.hiredFor).   CareersAdmin.mount(el, {view}) */
var CareersAdmin = (function () {
  'use strict';
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fail(e) { PaisleyUI.alert(e && e.code === 'permission-denied' ? 'The database refused this. The new rules may not be deployed yet.' : (e && e.message) || 'That did not work.', { type: 'error', title: 'Not saved' }); }
  function toast(m) { PaisleyUI.toast(m, 'success'); }
  function today() { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Nairobi' }).format(new Date()); }
  function plural(n, a) { return n + ' ' + a + (n === 1 ? '' : 's'); }
  var NATURE = { remote: 'Remote', hybrid: 'Hybrid', onsite: 'On site' }, TYPE = { full: 'Full time', part: 'Part time', contract: 'Contract', substitute: 'Substitute' };
  var PERIOD = { month: 'a month', hour: 'an hour', lesson: 'a lesson', term: 'a term' }, KS = { 2: 'Key Stage 2', 3: 'Key Stage 3', 4: 'Key Stage 4', 5: 'Key Stage 5' };
  function salary(j) {
    var s = j.salary; if (!s || !(s.min || s.max)) return '';
    var f = function (n) { return Number(n).toLocaleString('en-GB'); };
    return s.currency + ' ' + (s.min && s.max && s.min !== s.max ? f(s.min) + ' to ' + f(s.max) : f(s.min || s.max)) + ' ' + (PERIOD[s.period] || '');
  }
  var CSS = '.cj{display:grid;grid-template-columns:repeat(auto-fill,minmax(310px,1fr));gap:1rem}.cj-card{border:1px solid var(--line-soft);border-radius:14px;background:var(--surface);padding:1.2rem 1.25rem;display:flex;flex-direction:column;gap:.75rem}' +
    '.cj-card h4{font-size:1rem;font-weight:800;line-height:1.3;margin:0}.cj-meta{display:flex;flex-wrap:wrap;gap:.35rem .9rem;font-size:.78rem;font-weight:600;color:var(--muted)}.cj-meta i{color:var(--brand);width:14px;text-align:center;margin-right:.25rem}' +
    '.cj-seats{display:flex;gap:4px}.cj-seats i{flex:1;height:7px;border-radius:7px;background:var(--sage)}.cj-seats i.on{background:var(--brand)}.cj-foot{display:flex;gap:.5rem;align-items:center;margin-top:auto;padding-top:.8rem;border-top:1px solid var(--line-soft)}.cj-foot .sp{flex:1}.cj-sm{font-size:.76rem;font-weight:600;color:var(--muted)}' +
    '.cj-ticks{display:flex;flex-wrap:wrap;gap:.45rem}.cj-ticks label{display:inline-flex!important;gap:.4rem;align-items:center;border:1px solid var(--line);border-radius:8px;padding:.4rem .65rem;font-size:.8rem!important;text-transform:none!important;letter-spacing:0!important;color:var(--ink)!important;margin:0!important;cursor:pointer}.cj-ticks input{width:auto!important;accent-color:var(--brand-deep)}' +
    '.cj-ap{display:flex;gap:.8rem;align-items:center;padding:.75rem 0;border-bottom:1px solid var(--line-soft)}.cj-ap>div{flex:1;min-width:0}.cj-ap b{display:block;font-size:.9rem}';

  function mount(el, opts) {
    if (!document.getElementById('cj-css')) { var st = document.createElement('style'); st.id = 'cj-css'; st.textContent = CSS; document.head.appendChild(st); }
    var db = firebase.firestore(), jobs = null, apps = [], filter = 'all', dlg = null, watching = '';
    db.collection('careerJobs').onSnapshot(function (q) { jobs = q.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); }).sort(function (a, b) { return ms(b.createdAt) - ms(a.createdAt); }); paint(); }, function (e) { el.innerHTML = '<div class="panel"><div class="table-empty"><i class="fas fa-lock"></i>Jobs could not be loaded: ' + (e.code === 'permission-denied' ? 'the new database rules have not been deployed yet.' : esc(e.message)) + '</div></div>'; });
    db.collection('tutors').where('jobId', '>', '').onSnapshot(function (q) { apps = q.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); }); paint(); if (watching) applicants(watching); }, function () { });
    function ms(t) { return t && t.toMillis ? t.toMillis() : Date.now(); }
    function job(id) { return (jobs || []).filter(function (j) { return j.id === id; })[0]; }
    function forJob(id) { return apps.filter(function (a) { return a.jobId === id; }); }
    function over(j) { return j.status === 'open' && j.closesOn && j.closesOn < today(); }
    function tag(j) { return over(j) ? '<span class="badge b-declined">Date passed</span>' : { draft: '<span class="badge b-plain">Draft</span>', open: '<span class="badge b-confirmed">Open</span>', filled: '<span class="badge b-new">Filled</span>', closed: '<span class="badge b-declined">Closed</span>' }[j.status] || ''; }

    function paint() {
      if (!jobs) { el.innerHTML = '<div class="panel"><div class="table-empty"><i class="fas fa-spinner fa-spin"></i>Loading jobs…</div></div>'; return; }
      var open = jobs.filter(function (j) { return j.status === 'open' && !over(j); }), left = open.reduce(function (n, j) { return n + Math.max(0, j.positions - j.filled); }, 0);
      function stat(i, n, l) { return '<div class="stat-card"><div class="top-row"><div class="icon-wrap" style="background:var(--sage);color:var(--brand-deep)"><i class="fas ' + i + '"></i></div></div><div class="num">' + n + '</div><div class="lbl">' + l + '</div></div>'; }
      var list = jobs.filter(function (j) { return filter === 'all' || j.status === filter; });
      el.innerHTML = '<div class="stats-row">' + stat('fa-briefcase', open.length, 'Jobs open') + stat('fa-chair', left, 'Positions to fill') + stat('fa-users', apps.length, 'Applications to these jobs') + stat('fa-user-check', apps.filter(function (a) { return a.hiredFor; }).length, 'Hired through Careers') + '</div>' +
        '<div class="panel"><div class="panel-head"><div><h3>Tutor jobs</h3><div class="sub">Open and filled jobs show on the public careers page.</div></div><div style="display:flex;gap:.5rem;flex-wrap:wrap"><a class="btn btn-ghost btn-sm" href="/careers.html" target="_blank" rel="noopener"><i class="fas fa-arrow-up-right-from-square"></i> See the page</a><button class="btn btn-primary btn-sm" type="button" data-a="new"><i class="fas fa-plus"></i> Post a job</button></div></div>' +
        '<div class="filter-chips" style="margin-bottom:1rem">' + [['all', 'All'], ['open', 'Open'], ['draft', 'Drafts'], ['filled', 'Filled'], ['closed', 'Closed']].map(function (f) { return '<button type="button" class="chip-btn' + (filter === f[0] ? ' active' : '') + '" data-filter="' + f[0] + '">' + f[1] + '</button>'; }).join('') + '</div>' +
        (list.length ? '<div class="cj">' + list.map(function (j) {
          var n = forJob(j.id).length, seats = ''; for (var i = 0; i < Math.min(j.positions, 20); i++) seats += '<i' + (i < j.filled ? ' class="on"' : '') + '></i>';
          return '<article class="cj-card" data-id="' + esc(j.id) + '"><div style="display:flex;gap:.6rem;align-items:flex-start"><h4 style="flex:1">' + esc(j.title) + '</h4>' + tag(j) + '</div>' +
            '<div class="cj-meta"><span><i class="fas fa-location-dot"></i>' + esc([NATURE[j.nature], j.location].filter(Boolean).join(', ')) + '</span><span><i class="fas fa-clock"></i>' + esc(TYPE[j.employment] || '') + '</span><span><i class="fas fa-wallet"></i>' + esc(salary(j) || 'Salary not shown') + '</span>' + (j.closesOn ? '<span><i class="fas fa-calendar"></i>Closes ' + esc(j.closesOn) + '</span>' : '') + '</div>' +
            '<div><div class="cj-sm" style="display:flex;align-items:center;gap:.4rem;margin-bottom:.4rem"><span style="flex:1">' + j.filled + ' of ' + plural(j.positions, 'position') + ' taken</span><button class="mini-btn" type="button" data-a="less" aria-label="One position fewer taken" title="Free a position"' + (j.filled ? '' : ' disabled') + '><i class="fas fa-minus"></i></button><button class="mini-btn" type="button" data-a="more" aria-label="One more position taken" title="Mark a position taken"' + (j.filled < j.positions ? '' : ' disabled') + '><i class="fas fa-plus"></i></button></div><div class="cj-seats">' + seats + '</div></div>' +
            '<div class="cj-foot"><button class="btn btn-ghost btn-sm" type="button" data-a="apps" style="white-space:nowrap"><i class="fas fa-users"></i> ' + plural(n, 'applicant') + '</button><span class="sp"></span>' +
            (j.status === 'draft' ? '<button class="btn btn-primary btn-sm" type="button" data-a="open">Publish</button>' : j.status === 'closed' ? '<button class="btn btn-ghost btn-sm" type="button" data-a="open">Reopen</button>' : '<button class="btn btn-ghost btn-sm" type="button" data-a="close">Close</button>') +
            '<button class="mini-btn" type="button" data-a="edit" title="Edit" aria-label="Edit"><i class="fas fa-pen"></i></button><button class="mini-btn" type="button" data-a="copy" title="Copy as a new draft" aria-label="Copy as a new draft"><i class="fas fa-copy"></i></button><button class="mini-btn danger" type="button" data-a="delete" title="Delete" aria-label="Delete"><i class="fas fa-trash"></i></button></div></article>';
        }).join('') + '</div>' : '<div class="table-empty"><i class="fas fa-briefcase"></i>' + (jobs.length ? 'No jobs here.' : 'No jobs posted yet. Post the first one.') + '</div>') + '</div>';
    }

    /* Taken positions change in a transaction, so two people at the desk cannot overfill a job. */
    function seat(id, by, app) {
      var ref = db.collection('careerJobs').doc(id), TS = firebase.firestore.FieldValue;
      return db.runTransaction(function (t) {
        return t.get(ref).then(function (d) {
          var j = d.data(), n = j.filled + by;
          if (n < 0) n = 0; if (n > j.positions) throw new Error('Every position for this job is already taken.');
          var status = n >= j.positions ? 'filled' : j.status === 'filled' ? 'open' : j.status;
          t.update(ref, { filled: n, status: status, updatedAt: TS.serverTimestamp() });
          if (app) t.update(db.collection('tutors').doc(app), by > 0 ? { hiredFor: id, status: 'Confirmed' } : { hiredFor: TS.delete(), status: 'Review' });
        });
      });
    }

    function dialog(title, body, foot, onClose) {
      if (dlg) dlg.close();
      var o = document.createElement('div'); o.className = 'modal-overlay open';
      o.innerHTML = '<div class="modal" role="dialog" aria-modal="true" aria-label="' + esc(title) + '"><div class="modal-head"><h3>' + esc(title) + '</h3><button class="modal-close" type="button" data-x aria-label="Close"><i class="fas fa-times"></i></button></div><div class="modal-body">' + body + '</div><div class="modal-foot">' + foot + '</div></div>';
      document.body.appendChild(o);
      function key(e) { if (e.key === 'Escape') close(); }
      function close() { document.removeEventListener('keydown', key); o.remove(); dlg = null; if (onClose) onClose(); }
      document.addEventListener('keydown', key); o.addEventListener('click', function (e) { if (e.target.closest('[data-x]')) close(); });
      dlg = { el: o, close: close }; return dlg;
    }

    function applicants(id) {
      var j = job(id), l = forJob(id).sort(function (a, b) { return ms(b.createdAt) - ms(a.createdAt); });
      var body = l.length ? l.map(function (a) {
        return '<div class="cj-ap" data-app="' + esc(a.id) + '"><div><b>' + esc(a.fullName) + '</b><span class="cj-sm">' + esc([a.primarySubject, a.experience, a.location].filter(Boolean).join(' · ')) + '</span></div>' + (a.hiredFor === id ? '<span class="badge b-confirmed">Hired</span>' : '<span class="badge b-plain">' + esc(a.status || 'New') + '</span>') +
          '<button class="mini-btn" type="button" data-p="view" title="Read the application" aria-label="Read the application"><i class="fas fa-eye"></i></button>' + (a.hiredFor === id ? '<button class="btn btn-ghost btn-sm" type="button" data-p="unhire">Undo</button>' : a.hiredFor ? '' : '<button class="btn btn-primary btn-sm" type="button" data-p="hire">Hire</button>') + '</div>';
      }).join('') : '<div class="table-empty"><i class="fas fa-users"></i>Nobody has applied for this job yet.</div>';
      if (watching === id && dlg) { dlg.el.querySelector('.modal-body').innerHTML = body; return; }
      var d = dialog('Applicants: ' + (j ? j.title : ''), body, '<button class="btn btn-ghost btn-sm" type="button" data-x>Close</button>', function () { watching = ''; });
      watching = id;
      d.el.addEventListener('click', function (e) {
        var b = e.target.closest('[data-p]'); if (!b) return;
        var a = b.closest('[data-app]').dataset.app;
        if (b.dataset.p === 'view') { d.close(); opts.view(a); return; }
        b.disabled = true;
        seat(id, b.dataset.p === 'hire' ? 1 : -1, a).then(function () { toast(b.dataset.p === 'hire' ? 'Hired. One more position is taken.' : 'Undone. The position is free again.'); }, function (er) { b.disabled = false; fail(er); });
      });
    }

    function edit(j, isCopy) {
      var isNew = !j || isCopy; j = j || { nature: 'remote', employment: 'part', positions: 1, keyStages: [4], salary: null, location: '' };
      var s = j.salary || {};
      function sel(id, label, map, v) { return '<div class="form-field"><label for="' + id + '">' + label + '</label><select id="' + id + '">' + Object.keys(map).map(function (k) { return '<option value="' + k + '"' + (k === v ? ' selected' : '') + '>' + esc(map[k]) + '</option>'; }).join('') + '</select></div>'; }
      function inp(id, label, v, extra, full) { return '<div class="form-field' + (full ? ' full' : '') + '"><label for="' + id + '">' + label + '</label><input id="' + id + '" value="' + esc(v == null ? '' : v) + '" ' + (extra || '') + '></div>'; }
      var subj = { '': 'Any subject' }; LMZ_SUBJECTS.forEach(function (x) { if (!/^(cbc|tech)-/.test(x.id)) subj[x.id] = x.name; });
      var d = dialog(isNew ? 'Post a job' : 'Edit job', '<div class="form-grid">' + inp('cjTitle', 'Job title', j.title, 'maxlength="120" placeholder="e.g. IGCSE Physics Tutor"', true) +
        sel('cjSubject', 'Subject', subj, j.subjectId || '') + sel('cjType', 'Type of work', TYPE, j.employment) + sel('cjNature', 'Where the work is done', NATURE, j.nature) + inp('cjLoc', 'Location', j.location, 'maxlength="120" placeholder="e.g. Nairobi, or Anywhere in Kenya"') +
        '<div class="form-field full"><label>Key Stages</label><div class="cj-ticks">' + Object.keys(KS).map(function (k) { return '<label><input type="checkbox" data-ks="' + k + '"' + ((j.keyStages || []).indexOf(Number(k)) !== -1 ? ' checked' : '') + '>' + KS[k] + '</label>'; }).join('') + '</div></div>' +
        inp('cjPos', 'Positions', j.positions, 'type="number" min="1" max="50"') + inp('cjClose', 'Closes on (optional)', isCopy ? '' : j.closesOn, 'type="date"') + inp('cjStart', 'Starts (optional)', j.starts, 'maxlength="60" placeholder="e.g. January 2027"') + inp('cjSchool', 'Partner school (optional)', j.schoolName, 'maxlength="100" placeholder="If the job is at a partner school"') +
        '<div class="form-field full"><label>Salary</label><div class="cj-ticks"><label><input type="checkbox" id="cjShow"' + (salary(j) ? ' checked' : '') + '>Show the salary on the careers page</label></div></div><div class="form-field full" id="cjPay"><div class="form-grid">' +
        sel('cjCur', 'Currency', { KES: 'KES', USD: 'USD', GBP: 'GBP' }, s.currency || 'KES') + sel('cjPer', 'Paid by', { month: 'Month', hour: 'Hour', lesson: 'Lesson', term: 'Term' }, s.period || 'month') + inp('cjMin', 'From', s.min, 'type="number" min="0"') + inp('cjMax', 'Up to (optional)', s.max, 'type="number" min="0"') + '</div></div>' +
        '<div class="form-field full"><label for="cjDesc">About the job</label><textarea id="cjDesc" rows="5" maxlength="4000">' + esc(j.description) + '</textarea></div><div class="form-field full"><label for="cjReq">What the tutor needs, one per line</label><textarea id="cjReq" rows="4" maxlength="2000">' + esc((j.requirements || []).join('\n')) + '</textarea></div></div>',
        '<button class="btn btn-ghost btn-sm" type="button" data-x>Cancel</button>' + (isNew || j.status === 'draft' ? '<button class="btn btn-ghost btn-sm" type="button" data-save="draft">Save as a draft</button><button class="btn btn-primary btn-sm" type="button" data-save="open">Publish</button>' : '<button class="btn btn-primary btn-sm" type="button" data-save="">Save</button>'));
      function v(id) { return d.el.querySelector('#' + id).value.trim(); }
      function pay() { d.el.querySelector('#cjPay').style.display = d.el.querySelector('#cjShow').checked ? '' : 'none'; }
      d.el.querySelector('#cjShow').onchange = pay; pay(); d.el.querySelector('#cjTitle').focus();
      d.el.querySelectorAll('[data-save]').forEach(function (b) {
        b.onclick = function () {
          var bad = '', show = d.el.querySelector('#cjShow').checked, min = Number(v('cjMin')) || 0, max = Number(v('cjMax')) || 0, pos = Math.round(Number(v('cjPos')) || 0), filled = isNew ? 0 : j.filled || 0;
          var ks = Array.prototype.map.call(d.el.querySelectorAll('[data-ks]:checked'), function (i) { return Number(i.dataset.ks); });
          if (!v('cjTitle')) bad = 'Give the job a title.'; else if (!ks.length) bad = 'Choose at least one Key Stage.'; else if (pos < 1 || pos > 50) bad = 'Positions must be between 1 and 50.'; else if (pos < filled) bad = filled + ' positions are already taken, so there cannot be fewer than that.';
          else if (show && !min) bad = 'Enter the salary, or choose not to show it.'; else if (show && max && max < min) bad = 'The higher salary must not be below the lower one.'; else if (b.dataset.save === 'open' && !v('cjDesc')) bad = 'Describe the job before publishing it.'; else if (b.dataset.save === 'open' && v('cjClose') && v('cjClose') < today()) bad = 'The closing date has already passed.';
          if (bad) { PaisleyUI.alert(bad, { type: 'warning', title: 'Check the job' }); return; }
          var status = b.dataset.save || (j.status === 'filled' && filled < pos ? 'open' : j.status === 'open' && filled >= pos ? 'filled' : j.status), TS = firebase.firestore.FieldValue.serverTimestamp(), sid = v('cjSubject');
          var data = { title: v('cjTitle'), subjectId: sid, subjectName: sid ? subj[sid] : '', keyStages: ks, employment: v('cjType'), nature: v('cjNature'), location: v('cjLoc'), positions: pos, filled: filled, closesOn: v('cjClose'), starts: v('cjStart'), schoolName: v('cjSchool'), salary: show ? { currency: v('cjCur'), period: v('cjPer'), min: min, max: max } : null,
            description: v('cjDesc'), requirements: v('cjReq').split('\n').map(function (x) { return x.replace(/^[\s•*-]+/, '').trim(); }).filter(Boolean).slice(0, 20), status: status, updatedAt: TS };
          if (status === 'open' && !j.postedAt || isNew && status === 'open') data.postedAt = TS;
          b.disabled = true;
          (isNew ? db.collection('careerJobs').add(Object.assign({ createdAt: TS }, data)) : db.collection('careerJobs').doc(j.id).update(data)).then(function () { d.close(); toast(status === 'open' ? 'The job is on the careers page.' : 'Saved.'); }, function (e) { b.disabled = false; fail(e); });
        };
      });
    }

    el.addEventListener('click', function (e) {
      var f = e.target.closest('[data-filter]'); if (f) { filter = f.dataset.filter; paint(); return; }
      var b = e.target.closest('[data-a]'); if (!b) return;
      if (b.dataset.a === 'new') return edit();
      var id = b.closest('[data-id]').dataset.id, j = job(id), ref = db.collection('careerJobs').doc(id), TS = firebase.firestore.FieldValue.serverTimestamp();
      switch (b.dataset.a) {
        case 'edit': return edit(j);
        case 'copy': return edit(j, true);
        case 'apps': return applicants(id);
        case 'more': case 'less': b.disabled = true; return seat(id, b.dataset.a === 'more' ? 1 : -1).catch(fail);
        case 'open':
          if (!j.description || (j.closesOn && j.closesOn < today())) { PaisleyUI.alert(!j.description ? 'Describe the job before publishing it.' : 'The closing date has passed. Choose a new one first.', { type: 'warning', title: 'Not published' }).then(function () { edit(j); }); return; }
          return ref.update({ status: j.filled >= j.positions ? 'filled' : 'open', postedAt: j.postedAt || TS, updatedAt: TS }).then(function () { toast('The job is on the careers page.'); }, fail);
        case 'close': return PaisleyUI.confirm('It leaves the careers page. Its applicants are kept, and you can reopen it.', { title: 'Close this job?', confirmLabel: 'Close the job' }).then(function (ok) { if (ok) return ref.update({ status: 'closed', updatedAt: TS }).catch(fail); });
        case 'delete': return PaisleyUI.confirm('"' + j.title + '" is removed for good. Applications stay under Tutor Applications.', { title: 'Delete this job?', confirmLabel: 'Delete', danger: true }).then(function (ok) { if (ok) return ref.delete().catch(fail); });
      }
    });
    paint();
  }
  return { mount: mount };
})();
