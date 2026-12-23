/* Demo: the closing page. The school's own numbers, what the demo did, and how to go ahead.
   The estimate uses only what the visitor enters; nothing is sent anywhere until they press send in their own mail app. */
(function () {
  'use strict';
  var D = PZDemo, U = DemoUI, L = PZLive, esc = U.esc; if (!D.guard()) return;
  var d = D.get(), s = d.school, V = { students: 200, teachers: 15, hours: 6, share: 40 }, MAIL = 'info@paisleystudio.online', TEL = '+254729981933';
  document.title = 'The next step for ' + s.name; U.demoBar('next');
  var subs = Object.keys(d.subs).length, marked = Object.keys(d.subs).filter(function (k) { return d.subs[k].status === 'graded'; }).length, seen = Object.keys(d.diary).length, regs = Object.keys(d.regs).length;
  function slide(k, label, min, max, unit) { return '<div class="sl"><label for="s-' + k + '"><span>' + label + '</span><output id="o-' + k + '"></output></label><input type="range" id="s-' + k + '" data-k="' + k + '" data-u="' + unit + '" min="' + min + '" max="' + max + '" value="' + V[k] + '"></div>'; }
  document.getElementById('pg').innerHTML = '<h1>What would this change at ' + esc(s.name) + '?</h1><p class="ld">Put in your own numbers. The sum is simple and it is yours: change anything you do not agree with.</p>' +
    '<section class="calc"><div><h2>Your school</h2>' + slide('students', 'Students', 20, 2000, '') + slide('teachers', 'Teachers', 2, 150, '') + slide('hours', 'Hours a week each teacher gives to marking books, registers, reports and calling parents', 1, 20, ' h') + slide('share', 'How much of that you think a system could take over', 10, 80, '%') + '</div>' +
    '<div class="res"><strong id="r-h"></strong><p>teacher hours back every term, using a 13-week term.</p><p class="eq" id="r-d"></p><small>This is an estimate from the numbers on the left, not a promise.</small></div></section>' +
    '<section class="did"><div><b>' + subs.toLocaleString('en-GB') + '</b><span>pieces of work handed in at your demo school, none of them on paper</span></div><div><b>' + marked.toLocaleString('en-GB') + '</b><span>marked and returned with a comment</span></div><div><b>' + seen.toLocaleString('en-GB') + '</b><span>times a parent opened their child’s work</span></div><div><b>' + regs + '</b><span>lesson registers taken</span></div></section>' +
    '<section class="go"><div><h2>Set it up for real</h2><ol><li>We meet and go through how your school works today.</li><li>We set up your classes, teachers and families on Paisley.</li><li>Your teachers are shown how to use it, and you start.</li></ol></div><div><a class="btn gold" id="mail"><i class="fas fa-calendar-check"></i>Ask for a meeting</a><a class="btn deep" href="tel:' + TEL + '"><i class="fas fa-phone"></i>Call +254 729 981 933</a><button class="btn ghost" id="sum"><i class="fas fa-file-pdf"></i>Download a summary to share</button></div></section>' +
    '<p class="muted small" style="text-align:center;margin-top:1.4rem"><a href="/demo/story">Watch the story again</a> or <a href="/demo/admin">go back to the school</a></p>';
  var $ = function (i) { return document.getElementById(i); };
  function n(x) { return Math.round(x).toLocaleString('en-GB'); }
  function hours() { return V.teachers * V.hours * V.share / 100 * 13; }
  function paint() {
    document.querySelectorAll('[data-k]').forEach(function (i) { V[i.dataset.k] = +i.value; $('o-' + i.dataset.k).textContent = n(i.value) + i.dataset.u; });
    $('r-h').textContent = n(hours());
    $('r-d').textContent = 'About ' + (hours() / V.teachers / 13).toFixed(1) + ' hours a week for each teacher, and one place for ' + n(V.students) + ' families to look.';
    $('mail').href = 'mailto:' + MAIL + '?subject=' + encodeURIComponent('Paisley for ' + s.name) + '&body=' + encodeURIComponent('Hello Paisley Studio,\n\nI tried the demo for ' + s.name + ' and would like a meeting.\n\nStudents: ' + V.students + '\nTeachers: ' + V.teachers + '\nCurriculum: ' + D.curriculum().label + '\n\nMy phone number:\nBest day and time:\n\n' + s.owner + '\n' + s.title);
  }
  document.querySelectorAll('[data-k]').forEach(function (i) { i.addEventListener('input', paint); });
  $('sum').onclick = function () {
    var p = L.Pdf().page(), y = 700; L.pdfHead(p, 'Running on Paisley Studio', /^The /.test(s.owner) ? 'Prepared for the ' + s.title.toLowerCase() : 'Prepared for ' + s.owner + ', ' + s.title);
    p.text(n(hours()) + ' teacher hours a term', 40, y, 24, { bold: true, color: '#245F5A' });
    y = p.wrap('An estimate from your own numbers: ' + V.teachers + ' teachers, ' + V.hours + ' hours a week each on marking, registers, reports and calling parents, ' + V.share + '% of it taken over, across a 13-week term.', 40, y - 24, 10.5, 510, { color: '#5A6E6A' }) - 18;
    [['Homework and classwork', 'Posted once. Students, parents and tutors have it at the same moment. Hand-ins arrive with the time, and marks go home with the comment.'], ['Guardian Diary', 'Parents mark each piece of work as seen and can answer. The school sees which families are following.'], ['Registers', 'Taken in every lesson. Parents of absent students are told when the register is submitted.'],
      ['Exams and online tests', 'Papers reach the parent, results are released by the school, and online tests record when a student leaves the page.'], ['A brief for the head', 'Marks, attendance and missing work read together, so a student who is slipping is seen early.'], ['Report cards', 'Built from marks already given, with positions, comments, signature and stamp.']].forEach(function (x) { p.rect(40, y - 26, 4, 38, '#55BFB3').text(x[0], 54, y, 12, { bold: true, color: '#245F5A' }); y = Math.min(y - 48, p.wrap(x[1], 54, y - 16, 10, 495) - 14); });
    p.rect(40, 70, 515, 62, '#F1F9F7').text('Next step', 54, 112, 12, { bold: true, color: '#245F5A' }).text('Ask for a meeting: ' + MAIL + '   |   +254 729 981 933   |   paisleystudio.online', 54, 92, 10, { max: 490 });
    p.rect(0, 0, 595, 34, '#245F5A').text('Paisley Studio', 40, 13, 9, { bold: true, color: '#FFFFFF' });
    var u = URL.createObjectURL(p.blob()), a = document.createElement('a'); a.href = u; a.download = s.name + ' - Paisley summary.pdf'; a.click(); setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
  };
  paint();
})();
