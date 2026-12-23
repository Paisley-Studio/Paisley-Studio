/* careers.html: jobs the Studio Desk has open or filled (careerJobs, js/admin/careers.js), and the
   application form at /careers/apply?job=ID, sent to applyForJob (functions/careers.js). */
(function () {
  'use strict';
  var NATURE = { remote: 'Remote', hybrid: 'Hybrid', onsite: 'On site' }, TYPE = { full: 'Full time', part: 'Part time', contract: 'Contract', substitute: 'Substitute' }, PERIOD = { month: 'a month', hour: 'an hour', lesson: 'a lesson', term: 'a term' };
  var ICON = { mathematics: 'fa-calculator', physics: 'fa-atom', chemistry: 'fa-flask', biology: 'fa-dna', english: 'fa-book-open', history: 'fa-landmark', geography: 'fa-earth-africa' };
  var jobs = [], $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function money(n) { return Number(n).toLocaleString('en-GB'); }
  function pay(j) { var s = j.salary; if (!s || !(s.min || s.max)) return ''; return s.currency + ' ' + (s.min && s.max && s.min !== s.max ? money(s.min) + ' to ' + money(s.max) : money(s.min || s.max)); }
  function day(d) { return new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }); }
  function none(title, text) { return '<div class="job-none"><i class="fas fa-seedling l"></i><h3>' + title + '</h3><p>' + text + '</p><a class="btn btn-primary" href="/careers/apply">Send a general application</a></div>'; }

  function card(j) {
    var left = j.positions - j.filled, done = j.status === 'filled' || left <= 0, p = pay(j), where = [NATURE[j.nature], j.location].filter(Boolean).join(', ');
    var ks = (j.keyStages || []).map(function (k) { return 'KS' + k; }).join(', ');
    var facts = [['Subject', j.subjectName], ['Key Stages', ks], ['Type of work', TYPE[j.employment]], ['Where', where], ['Salary', p ? p + ' ' + PERIOD[j.salary.period] : 'Discussed at interview'], ['Positions left', done ? 'None' : left + ' of ' + j.positions], ['Starts', j.starts], ['Closes', j.closesOn ? day(j.closesOn) : '']];
    return '<details class="job' + (done ? ' done' : '') + '" id="job-' + esc(j.id) + '"><summary><span class="job-ic"><i class="fas ' + (ICON[j.subjectId] || 'fa-chalkboard-user') + '"></i></span><div><h3>' + esc(j.title) + (done ? '<span class="job-tag done">Filled</span>' : left === 1 && j.positions > 1 ? '<span class="job-tag">Last position</span>' : '') + '</h3>' +
      '<div class="job-meta"><span><i class="fas fa-location-dot"></i>' + esc(where) + '</span><span><i class="fas fa-clock"></i>' + esc(TYPE[j.employment] || '') + '</span>' + (ks ? '<span><i class="fas fa-layer-group"></i>' + esc(ks) + '</span>' : '') + (j.schoolName ? '<span><i class="fas fa-school"></i>' + esc(j.schoolName) + '</span>' : '') + '</div></div>' +
      '<div class="job-pay">' + (p ? esc(p) + '<small>' + esc(PERIOD[j.salary.period] || '') + '</small>' : '<small>Salary discussed at interview</small>') + '</div><i class="fas fa-chevron-down job-chev" aria-hidden="true"></i></summary>' +
      '<div class="job-more"><div><p>' + esc(j.description) + '</p>' + ((j.requirements || []).length ? '<h4>What you need</h4><ul>' + j.requirements.map(function (r) { return '<li><i class="fas fa-check"></i><span>' + esc(r) + '</span></li>'; }).join('') + '</ul>' : '') + '</div>' +
      '<aside class="job-facts"><dl>' + facts.filter(function (f) { return f[1]; }).map(function (f) { return '<div><dt>' + f[0] + '</dt><dd>' + esc(f[1]) + '</dd></div>'; }).join('') + '</dl>' + (done ? '<a class="btn btn-ghost" href="/careers/apply">Apply for future jobs</a>' : '<a class="btn btn-primary" href="/careers/apply?job=' + encodeURIComponent(j.id) + '">Apply for this job <i class="fas fa-arrow-right"></i></a>') + '</aside></div></details>';
  }
  function paint() {
    var q = $('jobFind').value.trim().toLowerCase(), n = $('jobNature').value, t = $('jobType').value, k = Number($('jobKs').value);
    var list = jobs.filter(function (j) { return (!q || [j.title, j.subjectName, j.location, j.schoolName].join(' ').toLowerCase().indexOf(q) !== -1) && (!n || j.nature === n) && (!t || j.employment === t) && (!k || (j.keyStages || []).indexOf(k) !== -1); });
    var open = list.filter(function (j) { return j.status === 'open'; }).length;
    $('jobCount').textContent = list.length ? open + (open === 1 ? ' job' : ' jobs') + ' open now' : '';
    $('jobList').innerHTML = list.length ? list.map(card).join('') : jobs.length ? none('No jobs match that', 'Try fewer filters, or send a general application and we will keep it for the right job.') : none('No jobs are open right now', 'We hire through the year. Send a general application and we will write to you when a job fits.');
  }

  /* ---------- the application form ---------- */
  function facts(j) { return [['Subject', j.subjectName], ['Pay', pay(j) && pay(j) + ' ' + (PERIOD[j.salary.period] || '')], ['Where', [NATURE[j.nature], j.location].filter(Boolean).join(', ')], ['Type', TYPE[j.employment]], ['School', j.schoolName], ['Starts', j.starts], ['Closes', j.closesOn ? day(j.closesOn) : '']].filter(function (f) { return f[1]; }); }
  function applyPage() {
    var id = new URLSearchParams(location.search).get('job') || '', F = $('af'), job = null;
    $('jobsView').hidden = true; $('applyView').hidden = false;
    function stop(title, text) { $('afTitle').textContent = 'Apply'; $('afLead').textContent = ''; $('afBody').innerHTML = '<div class="job-none"><i class="fas fa-circle-info l"></i><h3>' + title + '</h3><p>' + text + '</p><a class="btn btn-primary" href="/careers">See all jobs</a></div>'; }
    function show() {
      var t = job ? job.title : 'General application';
      document.title = t + ' | Apply | Paisley Studio'; $('afTitle').textContent = t;
      $('afLead').textContent = job ? 'Fill in this form to apply for this job.' : 'No job that fits today? Send us your details and we will keep them for the right one.';
      $('afSide').innerHTML = job ? '<h2>The job</h2><div class="job-facts"><dl>' + facts(job).map(function (f) { return '<div><dt>' + f[0] + '</dt><dd>' + esc(f[1]) + '</dd></div>'; }).join('') + '</dl></div><details><summary>About the job</summary><p>' + esc(job.description) + '</p>' + ((job.requirements || []).length ? '<ul>' + job.requirements.map(function (r) { return '<li>' + esc(r) + '</li>'; }).join('') + '</ul>' : '') + '</details>'
        : '<h2>What happens next</h2><p>You get an email with a reference. We write to you when a job fits what you teach.</p>';
      var qs = job && job.questions || [];
      if (qs.length) { $('afQuestions').hidden = false; $('afQuestions').innerHTML = qs.map(function (q, i) { return '<div class="f"><label for="af-q' + i + '">' + esc(q) + '</label><textarea id="af-q' + i + '" rows="2" maxlength="1500"></textarea></div>'; }).join(''); }
      if (job && job.subjectName) $('af-subjects').value = job.subjectName;
      $('afWrap').hidden = false;
    }
    if (!id) show();
    else if (!/^[\w-]{1,60}$/.test(id)) stop('That job was not found', 'The link may be old. The jobs page has everything that is open now.');
    else firebase.firestore().collection('careerJobs').doc(id).get().then(function (d) {
      var today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Nairobi' }).format(new Date()); job = d.exists ? d.data() : null;
      if (!job || job.status !== 'open' || (job.closesOn && job.closesOn < today)) stop('This job is no longer taking applications', 'It has been filled or has closed. Have a look at the other jobs.'); else show();
    }).catch(function (e) { if (e && e.code === 'permission-denied') stop('This job is no longer taking applications', 'It has been filled or has closed. Have a look at the other jobs.'); else stop('The job could not be loaded', 'Check your connection and refresh the page.'); });

    function clear() { F.querySelectorAll('.f .err').forEach(function (x) { x.remove(); }); F.querySelectorAll('[aria-invalid]').forEach(function (x) { x.removeAttribute('aria-invalid'); }); $('afError').textContent = ''; }
    function wrong(field, text) {
      var i = field && $('af-' + field); if (!i) { $('afError').textContent = text; return; }
      var e = document.createElement('div'); e.className = 'err'; e.id = 'afBad'; e.textContent = text; i.closest('.f').appendChild(e);
      i.setAttribute('aria-invalid', 'true'); i.setAttribute('aria-describedby', 'afBad'); i.focus(); i.scrollIntoView({ block: 'center' });
    }
    function read(field) {
      var f = $('af-' + field).files[0]; if (!f) return Promise.resolve(null);
      if (f.size > 3.5 * 1024 * 1024) return Promise.reject({ details: { field: field }, message: 'This file is over 3.5 MB. Save a smaller copy and try again.' });
      return new Promise(function (ok, no) { var r = new FileReader(); r.onload = function () { ok({ name: f.name, data: String(r.result).split(',')[1] || '' }); }; r.onerror = function () { no({ details: { field: field }, message: 'This file could not be read. Choose it again.' }); }; r.readAsDataURL(f); });
    }
    F.addEventListener('submit', function (ev) {
      ev.preventDefault(); clear();
      var v = {}, b = $('afSend');
      ['fullName', 'email', 'phone', 'location', 'qualification', 'institution', 'experience', 'currentRole', 'subjects', 'tsc', 'letter', 'availableFrom', 'expectedPay', 'link', 'referees', 'website'].forEach(function (k) { v[k] = $('af-' + k).value.trim(); });
      v.curricula = Array.prototype.map.call(F.querySelectorAll('#af-curricula input:checked'), function (i) { return i.value; });
      v.answers = (job && job.questions || []).map(function (q, i) { return $('af-q' + i).value.trim(); });
      v.consent = $('af-consent').checked; v.jobId = id || 'general';
      var need = [['fullName', 'Enter your full name.'], ['email', 'Enter your email address.'], ['phone', 'Enter your phone number.'], ['location', 'Tell us where you live.'], ['qualification', 'Choose your highest qualification.'], ['institution', 'Tell us what you studied and where.'], ['experience', 'Choose your teaching experience.'], ['subjects', 'Tell us the subjects you teach.'], ['letter', 'Tell us why you want this job.']];
      for (var n = 0; n < need.length; n++) if (!v[need[n][0]]) return wrong(need[n][0], need[n][1]);
      for (n = 0; n < v.answers.length; n++) if (!v.answers[n]) return wrong('q' + n, 'Answer this question.');
      if (!v.availableFrom) return wrong('availableFrom', 'Tell us when you can start.');
      if (!$('af-cv').files[0]) return wrong('cv', 'Attach your CV.');
      if (!v.consent) return wrong('consent', 'Tick this box so we can use your details.');
      b.disabled = true; b.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Sending';
      Promise.all([read('cv'), read('certificate')]).then(function (f) { v.cv = f[0]; v.certificate = f[1]; return firebase.functions().httpsCallable('applyForJob')(v); }).then(function (r) {
        $('afLead').textContent = '';
        $('afBody').innerHTML = '<div class="job-none" role="status" tabindex="-1" id="afDone"><i class="fas fa-circle-check l"></i><h3>Your application is in</h3><p>Your reference is <b>' + esc(r.data.ref) + '</b>. Keep it for any question about this application. We will write to ' + esc(v.email) + '.</p><a class="btn btn-ghost" href="/careers">Back to all jobs</a></div>';
        $('afDone').focus(); window.scrollTo(0, 0);
      }).catch(function (e) {
        b.disabled = false; b.textContent = 'Send application';
        wrong(e.details && e.details.field, e.message && !/^internal$/i.test(e.message) ? e.message : 'Your application was not sent. Check your connection and try again.');
      });
    });
  }
  if (/\/careers\/apply\/?$/.test(location.pathname)) { applyPage(); return; }

  ['jobFind', 'jobNature', 'jobType', 'jobKs'].forEach(function (id) { $(id).addEventListener('input', paint); });
  var linked = location.hash;
  firebase.firestore().collection('careerJobs').where('status', 'in', ['open', 'filled']).get().then(function (snap) {
    var today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Nairobi' }).format(new Date());
    var at = function (j) { return j.postedAt && j.postedAt.toMillis ? j.postedAt.toMillis() : 0; };
    jobs = snap.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); }).filter(function (j) { return j.status === 'filled' || !j.closesOn || j.closesOn >= today; })
      .sort(function (a, b) { return (a.status === 'filled') - (b.status === 'filled') || at(b) - at(a); });
    paint();
    var el = linked && document.getElementById(linked.slice(1)); if (el) { el.open = true; el.scrollIntoView(); }
  }).catch(function () { $('jobCount').textContent = ''; $('jobList').innerHTML = none('Jobs could not be loaded', 'Check your connection and refresh the page. You can still send a general application.'); });
})();
