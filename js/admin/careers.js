/* Admin > Careers: tutor jobs shown on careers.html. A job document is public while it is open or
   filled, so nothing private is ever put in it: a hidden salary is not saved at all, and who was
   hired is kept on the application. Applications come from careers.html (careerApplications) and are
   changed only through careersAdmin (functions/careers.js).   CareersAdmin.mount(el, {view}) */
var CareersAdmin = (function () {
  'use strict';
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fail(e) { PaisleyUI.alert(e && e.code === 'permission-denied' ? 'The database refused this. The new rules may not be deployed yet.' : (e && e.message) || 'That did not work.', { type: 'error', title: 'Not saved' }); }
  function toast(m) { PaisleyUI.toast(m, 'success'); }
  function today() { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Nairobi' }).format(new Date()); }
  function plural(n, a) { return n + ' ' + a + (n === 1 ? '' : 's'); }
  var NATURE = { remote: 'Remote', hybrid: 'Hybrid', onsite: 'On site' }, TYPE = { full: 'Full time', part: 'Part time', contract: 'Contract', substitute: 'Substitute' };
  var PERIOD = { month: 'a month', hour: 'an hour', lesson: 'a lesson', term: 'a term' }, KS = { 2: 'Key Stage 2', 3: 'Key Stage 3', 4: 'Key Stage 4', 5: 'Key Stage 5' };
  var STAGE = { new: 'New', reviewing: 'Reviewing', shortlisted: 'Shortlisted', interview: 'Interview', hired: 'Hired', declined: 'Declined' };
  function salary(j) {
    var s = j.salary; if (!s || !(s.min || s.max)) return '';
    var f = function (n) { return Number(n).toLocaleString('en-GB'); };
    return s.currency + ' ' + (s.min && s.max && s.min !== s.max ? f(s.min) + ' to ' + f(s.max) : f(s.min || s.max)) + ' ' + (PERIOD[s.period] || '');
  }
  var CSS = '.cj{display:grid;grid-template-columns:repeat(auto-fill,minmax(310px,1fr));gap:1rem}.cj-card{border:1px solid var(--line-soft);border-radius:14px;background:var(--surface);padding:1.2rem 1.25rem;display:flex;flex-direction:column;gap:.75rem}' +
    '.cj-card h4{font-size:1rem;font-weight:800;line-height:1.3;margin:0}.cj-meta{display:flex;flex-wrap:wrap;gap:.35rem .9rem;font-size:.78rem;font-weight:600;color:var(--muted)}.cj-meta i{color:var(--brand);width:14px;text-align:center;margin-right:.25rem}' +
    '.cj-seats{display:flex;gap:4px}.cj-seats i{flex:1;height:7px;border-radius:7px;background:var(--sage)}.cj-seats i.on{background:var(--brand)}.cj-foot{display:flex;gap:.5rem;align-items:center;margin-top:auto;padding-top:.8rem;border-top:1px solid var(--line-soft)}.cj-foot .sp{flex:1}.cj-sm{font-size:.76rem;font-weight:600;color:var(--muted)}' +
    '.cj-ticks{display:flex;flex-wrap:wrap;gap:.45rem}.cj-ticks label{display:inline-flex!important;gap:.4rem;align-items:center;border:1px solid var(--line);border-radius:8px;padding:.4rem .65rem;font-size:.8rem!important;text-transform:none!important;letter-spacing:0!important;color:var(--ink)!important;margin:0!important;cursor:pointer}.cj-ticks input{width:auto!important;accent-color:var(--brand-deep)}' +
    '.cj-root .chip-btn{border-radius:7px;text-transform:none;letter-spacing:0;font-size:.8rem;padding:.35rem .75rem}.cj-bar{display:flex;gap:.5rem;margin-bottom:.8rem;flex-wrap:wrap}.cj-bar input,.cj-bar select{height:34px;border:1px solid var(--line);border-radius:7px;padding:0 .7rem;font:inherit;font-size:.82rem;background:var(--surface);color:var(--ink);min-width:0}.cj-bar input{flex:1 1 240px}.cj-bar select{flex:0 1 240px}' +
    '.cj-two{display:grid;grid-template-columns:1fr 290px;gap:1.5rem}.cj-two h4{font-size:.86rem;font-weight:800;margin:1rem 0 .3rem}.cj-two p{white-space:pre-line;font-size:.86rem;line-height:1.6;overflow-wrap:anywhere;margin:0}.cj-two .detail-row{padding:.35rem 0;font-size:.84rem}.cj-two .detail-row .v{overflow-wrap:anywhere}.cj-act h4:first-child{margin-top:0}.cj-act .form-field{margin-bottom:.6rem}.cj-files{display:flex;flex-wrap:wrap;gap:.45rem}.cj-tell{display:flex;gap:.45rem;align-items:center;font-size:.82rem;font-weight:600;margin:0 0 .7rem;cursor:pointer}.cj-log{padding:.35rem 0;font-size:.82rem;border-bottom:1px solid var(--line-soft)}@media(max-width:760px){.cj-two{grid-template-columns:1fr}}';

  function mount(el, opts) {
    el.classList.add('cj-root');
    if (!document.getElementById('cj-css')) { var st = document.createElement('style'); st.id = 'cj-css'; st.textContent = CSS; document.head.appendChild(st); }
    var db = firebase.firestore(), jobs = null, apps = [], people = [], tab = 'jobs', pick = { job: '', stage: '', q: '' }, filter = 'all', dlg = null, watching = '';
    db.collection('careerJobs').onSnapshot(function (q) { jobs = q.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); }).sort(function (a, b) { return ms(b.createdAt) - ms(a.createdAt); }); paint(); }, function (e) { el.innerHTML = '<div class="panel"><div class="table-empty"><i class="fas fa-lock"></i>Jobs could not be loaded: ' + (e.code === 'permission-denied' ? 'the new database rules have not been deployed yet.' : esc(e.message)) + '</div></div>'; });
    db.collection('tutors').where('jobId', '>', '').onSnapshot(function (q) { apps = q.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); }); paint(); }, function () { });
    db.collection('careerApplications').onSnapshot(function (q) {
      people = q.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); }); paint();
      var a = watching && dlg && person(watching); if (a) { dlg.el.querySelector('#cjInfo').innerHTML = info(a); dlg.el.querySelector('#cjNow').innerHTML = stage(a.stage); }
    }, fail);
    function ms(t) { return t && t.toMillis ? t.toMillis() : Date.now(); }
    function job(id) { return (jobs || []).filter(function (j) { return j.id === id; })[0]; }
    function forJob(id) { return people.concat(apps).filter(function (a) { return a.jobId === id; }); }
    function over(j) { return j.status === 'open' && j.closesOn && j.closesOn < today(); }
    function tag(j) { return over(j) ? '<span class="badge b-declined">Date passed</span>' : { draft: '<span class="badge b-plain">Draft</span>', open: '<span class="badge b-confirmed">Open</span>', filled: '<span class="badge b-new">Filled</span>', closed: '<span class="badge b-declined">Closed</span>' }[j.status] || ''; }

    function paint() {
      if (!jobs) { el.innerHTML = '<div class="panel"><div class="table-empty"><i class="fas fa-spinner fa-spin"></i>Loading jobs…</div></div>'; return; }
      var open = jobs.filter(function (j) { return j.status === 'open' && !over(j); }), left = open.reduce(function (n, j) { return n + Math.max(0, j.positions - j.filled); }, 0);
      function stat(i, n, l) { return '<div class="stat-card"><div class="top-row"><div class="icon-wrap" style="background:var(--sage);color:var(--brand-deep)"><i class="fas ' + i + '"></i></div></div><div class="num">' + n + '</div><div class="lbl">' + l + '</div></div>'; }
      var fresh = people.filter(function (a) { return a.stage === 'new'; }).length, was = document.activeElement, typed = was && was.id === 'cjFind' ? [was.selectionStart, was.selectionEnd] : null;
      var list = jobs.filter(function (j) { return filter === 'all' || j.status === filter; });
      el.innerHTML = '<div class="stats-row">' + stat('fa-briefcase', open.length, 'Jobs open') + stat('fa-chair', left, 'Positions to fill') + stat('fa-users', people.length + apps.length, 'Applicants') + stat('fa-user-check', everyone().filter(function (a) { return a.stage === 'hired'; }).length, 'Hired through Careers') + '</div>' +
        '<div class="filter-chips" style="margin-bottom:.8rem"><button type="button" class="chip-btn' + (tab === 'jobs' ? ' active' : '') + '" data-tab="jobs">Jobs</button><button type="button" class="chip-btn' + (tab === 'people' ? ' active' : '') + '" data-tab="people">Applicants' + (fresh ? ', ' + fresh + ' new' : '') + '</button></div>' +
        (tab === 'people' ? '<div class="panel"><div class="panel-head"><div><h3>Applicants</h3><div class="sub">Everyone who applied from the careers page. Open one to read every answer and the CV.</div></div></div>' + applicantsHtml() + '</div>' :
        '<div class="panel"><div class="panel-head"><div><h3>Tutor jobs</h3><div class="sub">Open and filled jobs show on the public careers page.</div></div><div style="display:flex;gap:.5rem;flex-wrap:wrap"><a class="btn btn-ghost btn-sm" href="/careers" target="_blank" rel="noopener"><i class="fas fa-arrow-up-right-from-square"></i> See the page</a><button class="btn btn-primary btn-sm" type="button" data-a="new"><i class="fas fa-plus"></i> Post a job</button></div></div>' +
        '<div class="filter-chips" style="margin-bottom:1rem">' + [['all', 'All'], ['open', 'Open'], ['draft', 'Drafts'], ['filled', 'Filled'], ['closed', 'Closed']].map(function (f) { return '<button type="button" class="chip-btn' + (filter === f[0] ? ' active' : '') + '" data-filter="' + f[0] + '">' + f[1] + '</button>'; }).join('') + '</div>' +
        (list.length ? '<div class="cj">' + list.map(function (j) {
          var n = forJob(j.id).length, seats = ''; for (var i = 0; i < Math.min(j.positions, 20); i++) seats += '<i' + (i < j.filled ? ' class="on"' : '') + '></i>';
          return '<article class="cj-card" data-id="' + esc(j.id) + '"><div style="display:flex;gap:.6rem;align-items:flex-start"><h4 style="flex:1">' + esc(j.title) + '</h4>' + tag(j) + '</div>' +
            '<div class="cj-meta"><span><i class="fas fa-location-dot"></i>' + esc([NATURE[j.nature], j.location].filter(Boolean).join(', ')) + '</span><span><i class="fas fa-clock"></i>' + esc(TYPE[j.employment] || '') + '</span><span><i class="fas fa-wallet"></i>' + esc(salary(j) || 'Salary not shown') + '</span>' + (j.closesOn ? '<span><i class="fas fa-calendar"></i>Closes ' + esc(j.closesOn) + '</span>' : '') + '</div>' +
            '<div><div class="cj-sm" style="display:flex;align-items:center;gap:.4rem;margin-bottom:.4rem"><span style="flex:1">' + j.filled + ' of ' + plural(j.positions, 'position') + ' taken</span><button class="mini-btn" type="button" data-a="less" aria-label="One position fewer taken" title="Free a position"' + (j.filled ? '' : ' disabled') + '><i class="fas fa-minus"></i></button><button class="mini-btn" type="button" data-a="more" aria-label="One more position taken" title="Mark a position taken"' + (j.filled < j.positions ? '' : ' disabled') + '><i class="fas fa-plus"></i></button></div><div class="cj-seats">' + seats + '</div></div>' +
            '<div class="cj-foot"><button class="btn btn-ghost btn-sm" type="button" data-a="apps" style="white-space:nowrap"><i class="fas fa-users"></i> ' + plural(n, 'applicant') + '</button><span class="sp"></span>' +
            (j.status === 'draft' ? '<button class="btn btn-primary btn-sm" type="button" data-a="open">Publish</button>' : j.status === 'closed' ? '<button class="btn btn-ghost btn-sm" type="button" data-a="open">Reopen</button>' : '<button class="btn btn-ghost btn-sm" type="button" data-a="close">Close</button>') +
            '<button class="mini-btn" type="button" data-a="edit" title="Edit" aria-label="Edit"><i class="fas fa-pen"></i></button><button class="mini-btn" type="button" data-a="copy" title="Copy as a new draft" aria-label="Copy as a new draft"><i class="fas fa-copy"></i></button><button class="mini-btn danger" type="button" data-a="delete" title="Delete" aria-label="Delete"><i class="fas fa-trash"></i></button></div></article>';
        }).join('') + '</div>' : '<div class="table-empty"><i class="fas fa-briefcase"></i>' + (jobs.length ? 'No jobs here.' : 'No jobs posted yet. Post the first one.') + '</div>') + '</div>');
      if (typed) { var i = el.querySelector('#cjFind'); i.focus(); i.setSelectionRange(typed[0], typed[1]); }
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

    /* ---------- applicants (careerApplications, written by functions/careers.js) ---------- */
    function call(d) { return firebase.functions().httpsCallable('careersAdmin')(d).then(function (r) { return r.data; }); }
    function when(m) { return new Date(m).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Nairobi' }); }
    function stage(s) { return '<span class="badge ' + ({ hired: 'b-confirmed', declined: 'b-declined', new: 'b-new' }[s] || 'b-plain') + '">' + esc(STAGE[s] || s) + '</span>'; }
    function person(id) { return people.filter(function (a) { return a.id === id; })[0]; }
    /* Applications sent through the old tutor form, before jobs had their own, sit in the same list. */
    function everyone() {
      return people.concat(apps.map(function (a) { return { id: a.id, old: true, fullName: a.fullName, email: a.email, phone: a.phone, jobId: a.jobId, jobTitle: a.jobTitle, subjects: a.primarySubject, experience: a.experience, location: a.location, stage: a.hiredFor ? 'hired' : 'new', createdAt: a.createdAt }; }))
        .sort(function (a, b) { return ms(b.createdAt) - ms(a.createdAt); });
    }
    function applicantsHtml() {
      var all = everyone(), inJob = all.filter(function (a) { return !pick.job || a.jobId === pick.job; }), q = pick.q.toLowerCase();
      var l = inJob.filter(function (a) { return (!pick.stage || a.stage === pick.stage) && (!q || [a.fullName, a.email, a.phone, a.subjects, a.location, a.ref, a.qualification, a.institution].join(' ').toLowerCase().indexOf(q) !== -1); });
      var titles = {}; all.forEach(function (a) { titles[a.jobId] = a.jobTitle || 'Job'; }); (jobs || []).forEach(function (j) { titles[j.id] = j.title; });
      return '<div class="cj-bar"><input id="cjFind" type="search" placeholder="Search name, email, phone or reference" aria-label="Search applicants" value="' + esc(pick.q) + '"><select id="cjJob" aria-label="Job"><option value="">All jobs</option>' + Object.keys(titles).map(function (k) { return '<option value="' + esc(k) + '"' + (k === pick.job ? ' selected' : '') + '>' + esc(titles[k]) + '</option>'; }).join('') + '</select></div>' +
        '<div class="filter-chips" style="margin-bottom:.8rem">' + [['', 'All']].concat(Object.keys(STAGE).map(function (k) { return [k, STAGE[k]]; })).map(function (s) { var n = inJob.filter(function (a) { return !s[0] || a.stage === s[0]; }).length; return '<button type="button" class="chip-btn' + (pick.stage === s[0] ? ' active' : '') + '" data-stage="' + s[0] + '">' + s[1] + ' ' + n + '</button>'; }).join('') + '</div>' +
        (l.length ? '<div class="table-wrap" style="overflow-x:auto"><table><thead><tr><th>Applicant</th><th>Job</th><th>Teaches</th><th>Experience</th><th>Applied</th><th>Stage</th><th></th></tr></thead><tbody>' + l.map(function (a) {
          return '<tr data-app="' + esc(a.id) + '"' + (a.old ? ' data-old="1"' : '') + '><td><b>' + esc(a.fullName) + '</b><div class="cj-sm">' + esc([a.email, a.phone].filter(Boolean).join(', ')) + '</div></td><td>' + esc(titles[a.jobId] || a.jobTitle) + '</td><td>' + esc(a.subjects) + '</td><td>' + esc(a.experience) + '</td><td>' + esc(when(ms(a.createdAt)).split(',')[0]) + '</td><td>' + stage(a.stage) + '</td><td style="white-space:nowrap;text-align:right">' +
            (a.old ? '<button class="btn btn-ghost btn-sm" type="button" data-p="' + (a.stage === 'hired' ? 'unhire">Undo hire' : 'hire">Hire') + '</button> ' : '') + '<button class="btn btn-ghost btn-sm" type="button" data-p="view">Open</button></td></tr>';
        }).join('') + '</tbody></table></div>' : '<div class="table-empty"><i class="fas fa-users"></i>' + (all.length ? 'No applicants match that.' : 'Nobody has applied yet. New applications appear here straight away.') + '</div>');
    }

    function info(a) {
      function sec(title, rows) { rows = rows.filter(function (r) { return r[1]; }); return rows.length ? '<h4>' + title + '</h4>' + rows.map(function (r) { return '<div class="detail-row"><span class="k">' + r[0] + '</span><span class="v">' + (r[2] || esc(r[1])) + '</span></div>'; }).join('') : ''; }
      function long(title, text) { return text ? '<h4>' + esc(title) + '</h4><p>' + esc(text) + '</p>' : ''; }
      var safe = /^https?:\/\/[^\s"'<>]+$/i.test(a.link || '') ? '<a href="' + esc(a.link) + '" target="_blank" rel="noopener noreferrer">' + esc(a.link) + '</a>' : '';
      var log = (a.history || []).map(function (h) { return { at: h.atMs, by: h.by, text: h.mail ? 'Email sent: ' + h.mail : h.to === 'new' && !h.by ? 'Applied' : 'Moved to ' + (STAGE[h.to] || h.to), more: h.text }; }).concat((a.notes || []).map(function (n) { return { at: n.atMs, by: n.by, text: 'Note', more: n.text }; })).sort(function (x, y) { return y.at - x.at; });
      return '<div class="cj-files">' + (a.files || []).map(function (f, i) { return '<button class="btn btn-ghost btn-sm" type="button" data-file="' + i + '"><i class="fas ' + (f.kind === 'cv' ? 'fa-file-lines' : 'fa-certificate') + '"></i> ' + (f.kind === 'cv' ? 'Open CV' : 'Open certificate') + ' <span class="cj-sm">' + (f.size < 1e6 ? Math.ceil(f.size / 1024) + ' KB' : (f.size / 1048576).toFixed(1) + ' MB') + '</span></button>'; }).join('') +
        '<a class="btn btn-ghost btn-sm" href="mailto:' + encodeURIComponent(a.email).replace('%40', '@') + '"><i class="fas fa-envelope"></i> Email</a><a class="btn btn-ghost btn-sm" href="tel:' + esc(String(a.phone).replace(/[^\d+]/g, '')) + '"><i class="fas fa-phone"></i> Call</a></div>' +
        sec('Contact', [['Email', a.email], ['Phone', a.phone], ['Lives in', a.location], ['Link', safe && a.link, safe]]) +
        sec('Teaching', [['Qualification', a.qualification], ['Studied', a.institution], ['Experience', a.experience], ['Current or last job', a.currentRole], ['Subjects', a.subjects], ['Curricula', (a.curricula || []).join(', ')], ['TSC number', a.tsc]]) +
        sec('This job', [['Can start', a.availableFrom], ['Pay expected', a.expectedPay], ['Reference', a.ref]]) +
        long('Why this job', a.letter) + (a.answers || []).map(function (x) { return long(x.question, x.answer); }).join('') + long('Referees', a.referees) +
        '<h4>History and notes</h4>' + log.map(function (h) { return '<div class="cj-log"><b>' + esc(h.text) + '</b> <span class="cj-sm">' + esc(when(h.at) + (h.by ? ', ' + h.by : '')) + '</span>' + (h.more ? '<p>' + esc(h.more) + '</p>' : '') + '</div>'; }).join('');
    }
    function mailFor(s, a) {
      var t = a.jobId === 'general' ? 'a teaching post' : 'the ' + a.jobTitle + ' job';
      return { shortlisted: ['You are on our shortlist', 'Thank you for applying for ' + t + '. We liked your application and have put you on our shortlist. We will write again soon about the next step.'],
        interview: ['Interview with Paisley Studio', 'Thank you for applying for ' + t + '. We would like to meet you for an interview.\n\nDate and time: \nWhere: \n\nPlease reply to this email to tell us whether that suits you.'],
        hired: ['Welcome to Paisley Studio', 'We are glad to offer you ' + t + '. We will write to you shortly with your start date and what we need from you.\n\nPlease reply to this email to accept.'],
        declined: ['Your application to Paisley Studio', 'Thank you for applying for ' + t + ' and for the time you put into it. We will not be taking your application further this time.\n\nWe wish you well, and you are welcome to apply for other jobs with us.'] }[s] || ['', ''];
    }
    function detail(id) {
      var a = person(id); if (!a) return;
      var d = dialog(a.fullName, '<div class="cj-two"><div id="cjInfo">' + info(a) + '</div><div class="cj-act"><h4>Stage: <span id="cjNow">' + stage(a.stage) + '</span></h4>' +
        '<div class="form-field"><label for="cjTo">Move to</label><select id="cjTo">' + Object.keys(STAGE).map(function (k) { return '<option value="' + k + '"' + (k === a.stage ? ' selected' : '') + '>' + STAGE[k] + '</option>'; }).join('') + '</select></div>' +
        '<label class="cj-tell"><input type="checkbox" id="cjTell"> Email them about it</label><div id="cjMail" style="display:none"><div class="form-field"><label for="cjSubj">Subject</label><input id="cjSubj" maxlength="150"></div><div class="form-field"><label for="cjMsg">Message</label><textarea id="cjMsg" rows="8" maxlength="4000"></textarea></div></div>' +
        '<button class="btn btn-primary btn-sm" type="button" data-do="stage">Save</button><h4 style="margin-top:1.2rem">Add a note</h4><div class="form-field"><textarea id="cjNote" rows="3" maxlength="2000" aria-label="Note" placeholder="Only the desk sees notes"></textarea></div><button class="btn btn-ghost btn-sm" type="button" data-do="note">Add note</button></div></div>',
        '<button class="btn btn-ghost btn-sm" type="button" data-do="delete" style="margin-right:auto"><i class="fas fa-trash"></i> Delete application</button><button class="btn btn-ghost btn-sm" type="button" data-x>Close</button>', function () { watching = ''; });
      d.el.querySelector('.modal').classList.add('wide'); watching = id;
      var $ = function (x) { return d.el.querySelector('#' + x); }, written = false;
      function mail() { var m = mailFor($('cjTo').value, a); $('cjMail').style.display = $('cjTell').checked ? '' : 'none'; if (!written) { $('cjSubj').value = m[0]; $('cjMsg').value = m[1]; } }
      $('cjTo').onchange = $('cjTell').onchange = mail; $('cjMsg').oninput = $('cjSubj').oninput = function () { written = true; };
      d.el.addEventListener('click', function (e) {
        var f = e.target.closest('[data-file]'), b = e.target.closest('[data-do]');
        if (f) { openFile(id, Number(f.dataset.file), f); return; }
        if (!b) return;
        function run(req, ok) { b.disabled = true; call(Object.assign({ id: id }, req)).then(function (r) { b.disabled = false; ok(r); }, function (er) { b.disabled = false; fail(er); }); }
        if (b.dataset.do === 'note') { if (!$('cjNote').value.trim()) return $('cjNote').focus(); run({ action: 'note', text: $('cjNote').value }, function () { $('cjNote').value = ''; toast('Note added.'); }); }
        if (b.dataset.do === 'stage') run({ action: 'stage', stage: $('cjTo').value, tell: $('cjTell').checked, subject: $('cjSubj').value, message: $('cjMsg').value }, function (r) {
          var name = STAGE[r.stage];
          if (r.sent === false) PaisleyUI.alert('The stage is now ' + name + ', but the email could not be sent. Write to ' + a.email + ' yourself.', { type: 'warning', title: 'Email not sent' }); else toast(r.sent ? 'Moved to ' + name + ' and emailed.' : 'Moved to ' + name + '.');
          $('cjTell').checked = false; written = false; mail();
        });
        if (b.dataset.do === 'delete') PaisleyUI.confirm('The application of ' + a.fullName + ', with the CV and notes, is removed for good.', { title: 'Delete this application?', confirmLabel: 'Delete', danger: true }).then(function (ok) { if (ok) run({ action: 'delete' }, function () { d.close(); toast('Application deleted.'); }); });
      });
    }
    /* PDFs and photos open in a new tab, Word files download. The tab opens on the click itself, or the browser blocks it. */
    function openFile(id, i, b) {
      var f = person(id).files[i], word = /word/.test(f.type), tab = word ? null : window.open('', '_blank');
      b.disabled = true;
      call({ action: 'file', id: id, index: i }).then(function (r) {
        b.disabled = false;
        var bin = atob(r.data), u8 = new Uint8Array(bin.length); for (var n = 0; n < bin.length; n++) u8[n] = bin.charCodeAt(n);
        var url = URL.createObjectURL(new Blob([u8], { type: r.type }));
        if (tab) tab.location = url; else { var l = document.createElement('a'); l.href = url; l.download = r.name; l.click(); }
        setTimeout(function () { URL.revokeObjectURL(url); }, 600000);
      }, function (e) { b.disabled = false; if (tab) tab.close(); fail(e); });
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
        '<div class="form-field full"><label for="cjDesc">About the job</label><textarea id="cjDesc" rows="5" maxlength="4000">' + esc(j.description) + '</textarea></div><div class="form-field full"><label for="cjReq">What the tutor needs, one per line</label><textarea id="cjReq" rows="4" maxlength="2000">' + esc((j.requirements || []).join('\n')) + '</textarea></div><div class="form-field full"><label for="cjAsk">Questions for applicants, one per line, up to 6 (optional)</label><textarea id="cjAsk" rows="3" maxlength="1300" placeholder="e.g. Have you taught online before?">' + esc((j.questions || []).join('\n')) + '</textarea></div></div>',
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
            description: v('cjDesc'), requirements: v('cjReq').split('\n').map(function (x) { return x.replace(/^[\s•*-]+/, '').trim(); }).filter(Boolean).slice(0, 20), questions: v('cjAsk').split('\n').map(function (x) { return x.trim().slice(0, 200); }).filter(Boolean).slice(0, 6), status: status, updatedAt: TS };
          if (status === 'open' && !j.postedAt || isNew && status === 'open') data.postedAt = TS;
          b.disabled = true;
          (isNew ? db.collection('careerJobs').add(Object.assign({ createdAt: TS }, data)) : db.collection('careerJobs').doc(j.id).update(data)).then(function () { d.close(); toast(status === 'open' ? 'The job is on the careers page.' : 'Saved.'); }, function (e) { b.disabled = false; fail(e); });
        };
      });
    }

    el.addEventListener('click', function (e) {
      var f = e.target.closest('[data-filter]'); if (f) { filter = f.dataset.filter; paint(); return; }
      if ((f = e.target.closest('[data-tab]'))) { tab = f.dataset.tab; pick = { job: '', stage: '', q: '' }; paint(); return; }
      if ((f = e.target.closest('[data-stage]'))) { pick.stage = f.dataset.stage; paint(); return; }
      if ((f = e.target.closest('[data-p]'))) {
        var row = f.closest('[data-app]'), who = row.dataset.app, act = f.dataset.p;
        if (act === 'view') return row.dataset.old ? opts.view(who) : detail(who);
        f.disabled = true; var up = act === 'hire';
        return seat(apps.filter(function (x) { return x.id === who; })[0].jobId, up ? 1 : -1, who).then(function () { toast(up ? 'Hired. One more position is taken.' : 'Undone. The position is free again.'); }, function (er) { f.disabled = false; fail(er); });
      }
      var b = e.target.closest('[data-a]'); if (!b) return;
      if (b.dataset.a === 'new') return edit();
      var id = b.closest('[data-id]').dataset.id, j = job(id), ref = db.collection('careerJobs').doc(id), TS = firebase.firestore.FieldValue.serverTimestamp();
      switch (b.dataset.a) {
        case 'edit': return edit(j);
        case 'copy': return edit(j, true);
        case 'apps': tab = 'people'; pick = { job: id, stage: '', q: '' }; return paint();
        case 'more': case 'less': b.disabled = true; return seat(id, b.dataset.a === 'more' ? 1 : -1).catch(fail);
        case 'open':
          if (!j.description || (j.closesOn && j.closesOn < today())) { PaisleyUI.alert(!j.description ? 'Describe the job before publishing it.' : 'The closing date has passed. Choose a new one first.', { type: 'warning', title: 'Not published' }).then(function () { edit(j); }); return; }
          return ref.update({ status: j.filled >= j.positions ? 'filled' : 'open', postedAt: j.postedAt || TS, updatedAt: TS }).then(function () { toast('The job is on the careers page.'); }, fail);
        case 'close': return PaisleyUI.confirm('It leaves the careers page. Its applicants are kept, and you can reopen it.', { title: 'Close this job?', confirmLabel: 'Close the job' }).then(function (ok) { if (ok) return ref.update({ status: 'closed', updatedAt: TS }).catch(fail); });
        case 'delete': return PaisleyUI.confirm('"' + j.title + '" is removed for good. Its applications are kept under Applicants.', { title: 'Delete this job?', confirmLabel: 'Delete', danger: true }).then(function (ok) { if (ok) return ref.delete().catch(fail); });
      }
    });
    el.addEventListener('input', function (e) { if (e.target.id === 'cjFind') { pick.q = e.target.value; paint(); } if (e.target.id === 'cjJob') { pick.job = e.target.value; paint(); } });
    paint();
  }
  return { mount: mount };
})();
