/* careers.html: jobs the Studio Desk has open or filled (careerJobs, js/admin/careers.js). */
(function () {
  'use strict';
  var NATURE = { remote: 'Remote', hybrid: 'Hybrid', onsite: 'On site' }, TYPE = { full: 'Full time', part: 'Part time', contract: 'Contract', substitute: 'Substitute' }, PERIOD = { month: 'a month', hour: 'an hour', lesson: 'a lesson', term: 'a term' };
  var ICON = { mathematics: 'fa-calculator', physics: 'fa-atom', chemistry: 'fa-flask', biology: 'fa-dna', english: 'fa-book-open', history: 'fa-landmark', geography: 'fa-earth-africa' };
  var jobs = [], $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function money(n) { return Number(n).toLocaleString('en-GB'); }
  function pay(j) { var s = j.salary; if (!s || !(s.min || s.max)) return ''; return s.currency + ' ' + (s.min && s.max && s.min !== s.max ? money(s.min) + ' to ' + money(s.max) : money(s.min || s.max)); }
  function day(d) { return new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }); }
  function none(title, text) { return '<div class="job-none"><i class="fas fa-seedling l"></i><h3>' + title + '</h3><p>' + text + '</p><a class="btn btn-primary" href="teach-with-us.html">Send a general application</a></div>'; }

  function card(j) {
    var left = j.positions - j.filled, done = j.status === 'filled' || left <= 0, p = pay(j), where = [NATURE[j.nature], j.location].filter(Boolean).join(', ');
    var ks = (j.keyStages || []).map(function (k) { return 'KS' + k; }).join(', ');
    var facts = [['Subject', j.subjectName], ['Key Stages', ks], ['Type of work', TYPE[j.employment]], ['Where', where], ['Salary', p ? p + ' ' + PERIOD[j.salary.period] : 'Discussed at interview'], ['Positions left', done ? 'None' : left + ' of ' + j.positions], ['Starts', j.starts], ['Closes', j.closesOn ? day(j.closesOn) : '']];
    return '<details class="job' + (done ? ' done' : '') + '" id="job-' + esc(j.id) + '"><summary><span class="job-ic"><i class="fas ' + (ICON[j.subjectId] || 'fa-chalkboard-user') + '"></i></span><div><h3>' + esc(j.title) + (done ? '<span class="job-tag done">Filled</span>' : left === 1 && j.positions > 1 ? '<span class="job-tag">Last position</span>' : '') + '</h3>' +
      '<div class="job-meta"><span><i class="fas fa-location-dot"></i>' + esc(where) + '</span><span><i class="fas fa-clock"></i>' + esc(TYPE[j.employment] || '') + '</span>' + (ks ? '<span><i class="fas fa-layer-group"></i>' + esc(ks) + '</span>' : '') + (j.schoolName ? '<span><i class="fas fa-school"></i>' + esc(j.schoolName) + '</span>' : '') + '</div></div>' +
      '<div class="job-pay">' + (p ? esc(p) + '<small>' + esc(PERIOD[j.salary.period] || '') + '</small>' : '<small>Salary discussed at interview</small>') + '</div></summary>' +
      '<div class="job-more"><div><p>' + esc(j.description) + '</p>' + ((j.requirements || []).length ? '<h4>What you need</h4><ul>' + j.requirements.map(function (r) { return '<li><i class="fas fa-check"></i><span>' + esc(r) + '</span></li>'; }).join('') + '</ul>' : '') + '</div>' +
      '<aside class="job-facts"><dl>' + facts.filter(function (f) { return f[1]; }).map(function (f) { return '<div><dt>' + f[0] + '</dt><dd>' + esc(f[1]) + '</dd></div>'; }).join('') + '</dl>' + (done ? '<a class="btn btn-ghost" href="teach-with-us.html">Apply for future jobs</a>' : '<a class="btn btn-primary" href="teach-with-us.html?job=' + encodeURIComponent(j.id) + '">Apply for this job <i class="fas fa-arrow-right"></i></a>') + '</aside></div></details>';
  }
  function paint() {
    var q = $('jobFind').value.trim().toLowerCase(), n = $('jobNature').value, t = $('jobType').value, k = Number($('jobKs').value);
    var list = jobs.filter(function (j) { return (!q || [j.title, j.subjectName, j.location, j.schoolName].join(' ').toLowerCase().indexOf(q) !== -1) && (!n || j.nature === n) && (!t || j.employment === t) && (!k || (j.keyStages || []).indexOf(k) !== -1); });
    var open = list.filter(function (j) { return j.status === 'open'; }).length;
    $('jobCount').textContent = list.length ? open + (open === 1 ? ' job' : ' jobs') + ' open now' : '';
    $('jobList').innerHTML = list.length ? list.map(card).join('') : jobs.length ? none('No jobs match that', 'Try fewer filters, or send a general application and we will keep it for the right job.') : none('No jobs are open right now', 'We hire through the year. Send a general application and we will write to you when a job fits.');
  }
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
